const site = "https://branches.dearjenniflora.com";
const headers = {
  "Access-Control-Allow-Origin": site, "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Access-Control-Allow-Headers":"Content-Type", "Cache-Control":"no-store",
  "X-Content-Type-Options":"nosniff"
};
const json = (data,status=200)=>Response.json(data,{status,headers});
const fail = (error,status=400)=>json({error},status);
const hash = async value => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))), b=>b.toString(16).padStart(2,"0")).join("");
const idPattern=/^[a-f0-9]{32}$/;
const uid=()=>crypto.randomUUID().replaceAll("-","");
async function run(req,env) {
  if(req.headers.get("Origin")!==site) return fail("请从枝间打开。",403);
  if(req.method==="OPTIONS") return new Response(null,{headers,status:204});
  if(req.method!=="POST"||!req.headers.get("Content-Type")?.startsWith("application/json")) return fail("无效请求。",405);
  if(Number(req.headers.get("Content-Length"))>10000) return fail("内容太长了。",413);
  const b=await req.json().catch(()=>null);
  if(!b || typeof b.key!=="string" || !/^[0-9a-f]{64}$/.test(b.key)) return fail("请重新打开链接。");
  const {op,id,boat}=b;
  const quota=await env.LIMIT.limit({key:(op==="open"?"read":"write")+":"+req.headers.get("CF-Connecting-IP")});
  if(!quota.success) return fail("操作太频繁，请稍后再试。",429);
  const sql=(q,...args)=>env.DB.prepare(q).bind(...args);
  const text=typeof b.text==="string"?b.text.trim():"";
  if(["create","answer","reply"].includes(op) && (!text||text.length>(op==="create"?100:800))) return fail("请检查内容长度。");
  if(op==="create"){
    const lake=uid();
    await sql("INSERT INTO lakes(id,question,owner_hash) VALUES(?,?,?)",lake,text,await hash(lake+b.key)).run();
    return json({id:lake},201);
  }
  if(typeof id!=="string"||!idPattern.test(id)) return fail("问题链接无效。");
  const t=await sql("SELECT question,owner_hash FROM lakes WHERE id=?",id).first();
  if(!t) return fail("问题已删除或链接无效。",404);
  const digest=await hash(id+b.key);
  const owner=t.owner_hash===digest;
  if(b.manage===true&&!owner) return fail("管理凭证不匹配。",403);
  if(op==="remove"){
    if(!owner) return fail("仅主人可删除。",403);
    await sql("DELETE FROM lakes WHERE id=?",id).run();
    return json({ok:true});
  }
  if(op==="answer"){
    if(owner) return fail("请使用访客链接。");
    const result=await sql("INSERT OR IGNORE INTO boats(id,lake,visitor_hash,body,shared) VALUES(?,?,?,?,?)",
      uid(),id,digest,text,Number(b.shared===true)).run();
    return result.meta.changes?json({ok:true},201):fail("已收到回信，请刷新查看。",409);
  }
  if(op==="reply"||op==="discard"){
    if(typeof boat!=="string"||!idPattern.test(boat)) return fail("回信无效。");
    const own=await sql("SELECT id FROM boats WHERE id=? AND lake=? AND (?=1 OR visitor_hash=?)",boat,id,Number(owner),digest).first();
    if(!own) return fail("无法访问这封回信。",403);
    if(op==="discard") await sql("DELETE FROM boats WHERE id=?",boat).run();
    else await sql("INSERT INTO messages(boat,by_owner,body) VALUES(?,?,?)",boat,Number(owner),text).run();
    return json({ok:true});
  }
  if(op==="thread"){
    if(typeof boat!=="string"||!idPattern.test(boat)) return fail("回信无效。");
    const {results}=await sql(`SELECT m.by_owner,m.body FROM messages m JOIN boats a ON a.id=m.boat
      WHERE a.lake=? AND a.id=? AND (?=1 OR a.visitor_hash=?) ORDER BY m.rowid`,id,boat,Number(owner),digest).all();
    return json({thread:results.map(m=>({guest:!m.by_owner,text:m.body}))});
  }
  if(op!=="open") return fail("无效操作。");
  const own=owner?null:await sql("SELECT id FROM boats WHERE lake=? AND visitor_hash=?",id,digest).first();
  const notes=[];
  if(owner||own){
    const rows=await sql(`SELECT id,body,shared,created, (SELECT count(*) FROM messages WHERE boat=boats.id) AS replies FROM boats WHERE lake=?
       AND (?=1 OR id=? OR shared=1) ORDER BY rowid DESC`,id,Number(owner),own?.id||"").all();
    for(const r of rows.results){
      const mine=own?.id===r.id;
      notes.push({id:r.id,text:r.body,mine,shared:!!r.shared,created:r.created,replies:(owner||mine)?r.replies:0});
    }
  }
  return json({q:t.question,owner,notes});
}
export default {async fetch(req,env){
  try{
    return await run(req,env);
  } catch {return fail("湖面有点忙，请稍后再试。",503)}
}};
