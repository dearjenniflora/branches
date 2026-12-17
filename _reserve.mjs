import {directory,schoolFeed,campusWrite,readCampus,checkCampus} from "./_campus.mjs";
// Only hashed identities are kept. Invitation links never carry a writer or manager key.
const uid = () => crypto.randomUUID().replaceAll('-','');
const hex = b => Array.from(new Uint8Array(b), n=>n.toString(16).padStart(2,'0')).join('');
const enc = new TextEncoder();
async function derive(pass, id) {
  const key=await crypto.subtle.importKey("raw",enc.encode(pass),"PBKDF2",false,["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:enc.encode(id),iterations:100000},key,256));
}
const hash = async s=>hex(await crypto.subtle.digest("SHA-256",enc.encode(s)));
const clean = (s,n)=>typeof s==="string" && s.length<=n && !/[\x00-\x08\x0b-\x1f]/.test(s) ? s.trim() : "";
const valid = id=>typeof id==="string" && /^[a-f0-9]{32}$/.test(id);
const mimeTypes = ["audio/mp4","audio/ogg","audio/webm","audio/mpeg","audio/wav","audio/x-m4a"];
function decode(s,mime) {
  if (!mimeTypes.includes(mime) || typeof s!=="string" || s.length>2000000) return;
  let raw;
  try {raw=atob(s)} catch {return}
  if(raw.length<24) return;
  const head=raw.slice(0,12);
  if (!(mime==="audio/webm"?head.startsWith("\x1a\x45\xdf\xa3"):
       mime==="audio/ogg"?head.startsWith("OggS"):mime==="audio/wav"?head.startsWith("RIFF")&&head.endsWith("WAVE"):
       mime==="audio/mpeg"?head.startsWith("ID3")||head.charCodeAt(0)===255:head.slice(4,8)==="ftyp")) return;
  return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
export async function reserve(req,env,cors){
  const headers={...cors,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
  const send=(data,status=200)=>Response.json(data,{status,headers});
  const fail=(error,status=400)=>send({error},status);
  const size=Number(req.headers.get("Content-Length"));
  if(size>2030000) return fail("录音太大，请缩短后再试。",413);
  const db=env.DB, sql=(q,...v)=>db.prepare(q).bind(...v);
  const all=async(...args)=>(await sql(...args).all()).results;
  const first=(...args)=>sql(...args).first();
  const run=(...args)=>sql(...args).run();
  const b=await req.json(), {op,id}=b, now=Date.now();
  const ip=req.headers.get("CF-Connecting-IP")||"dev";
  if((!["browse","mine","read","listen","random","schools","school"].includes(op)||b.pass) && env.RESERVE_WRITES &&
     !(await env.RESERVE_WRITES.limit({key:ip})).success) return fail("请稍等一分钟再试。",429);
  let key;
  const auth=req.headers.get("Authorization");
  if(auth){
    const res=await env.ACCOUNTS.fetch(new Request("https://branches-api.dearjenniflora.com/christmas-api/account",
      {headers:{Origin:env.SITE_ORIGIN||"https://branches.dearjenniflora.com",Authorization:auth}}));
    if(!res.ok) return fail("请回枝间重新登录。",401);
    const {username}=await res.json();
    if(username) key="account/"+username;
  }else if(typeof b.device==="string"&&/^[a-f0-9]{64}$/.test(b.device)) key="guest/"+b.device;
  if(!key) return fail("请允许使用浏览器存储后再试。",401);
  const me=await hash("reserve/v1/"+key);
  const offset=Number.isSafeInteger(b.offset)&&b.offset>=0?b.offset:0;
  const ctx={b,id,me,now,offset,sql,all,run,first,db,send,fail,clean,hash,uid};
  if(op==="schools"||op==="registerSchool")return directory(ctx);
  const fields="l.id,l.grove,l.category,l.recipient,l.signature,l.mime,l.seconds,l.created,g.title,g.scope";
  const join=" FROM reserve_leaves l JOIN reserve_groves g ON g.id=l.grove ";
  if(op==="mine"){
    const groves=await all("SELECT id,title,scope,collecting FROM reserve_groves WHERE owner=? ORDER BY created DESC",me);
    const leaves=await all("SELECT "+fields+join+"WHERE l.writer=? ORDER BY l.created DESC LIMIT 100 OFFSET ?",me,offset);
    const notes=await all("SELECT n.id,n.note,n.created,n.seen,n.leaf,l.recipient, g.scope FROM reserve_notes n JOIN reserve_leaves l ON n.leaf=l.id JOIN reserve_groves g ON l.grove=g.id WHERE l.writer=? ORDER BY n.created DESC LIMIT 100 OFFSET ?",me,offset);
    return send({groves,leaves,notes});
  }
  if(op==="seen"||op==="discard"){
    if(!valid(id)) return fail("纸条不存在");
    await run((op==="seen"?"UPDATE reserve_notes SET seen=1":"DELETE FROM reserve_notes")+" WHERE id=? AND leaf IN (SELECT id FROM reserve_leaves WHERE writer=?)",id,me);
    return send({ok:true});
  }
  if(op==="create"){
    const gid=uid(),title=clean(b.title,40),pass=clean(b.pass,64);
    if(!title||!["public","link","locked"].includes(b.scope)) return fail("请填写名称并选择可见范围。");
    if(b.scope==="locked" && pass.length<6) return fail("请设置至少 6 位口令。");
    await run("INSERT INTO reserve_groves VALUES(?,?,?,?,?,?,1,?)",gid,me,title,clean(b.intro,180),b.scope,b.scope==="locked"?await derive(pass,gid):"",now);
    return send({id:gid});
  }
  if(op==="groups"){
    const groves=await all("SELECT id,title,intro,collecting,(SELECT count(*) FROM reserve_leaves WHERE grove=g.id) AS total FROM reserve_groves g WHERE scope='public' AND id!='forest' ORDER BY created DESC LIMIT 24 OFFSET ?",offset);
    return send({groves});
  }
  const forLeaf=["read","reply","listen","remove","report","check"].includes(op);
  let leaf;
  if(forLeaf){
    if(!valid(id)) return fail("这片叶子已经不在这里了。",404);
    leaf=await first("SELECT id,grove,writer FROM reserve_leaves WHERE id=?",id);
    if(!leaf) return fail("这片叶子已经不在这里了。",404);
  }
  const gid=leaf?.grove||b.grove||"forest";
  if(gid!=="forest" && !valid(gid)) return fail("邀请链接有误。");
  const g=await first("SELECT * FROM reserve_groves WHERE id=?",gid);
  if(!g) return fail("找不到这片保留地。",404);
  const owner=g.owner===me, mine=leaf?.writer===me;
  const grove={id:g.id,title:g.title,intro:g.intro,scope:g.scope,collecting:g.collecting,owner};
  const campus=g.scope==="campus";
  ctx.grove=grove;
  if(op==="school") return campus?schoolFeed(ctx):fail("学校入口有误。",404);
  if(op==="check") return campus&&!mine?checkCampus(ctx):fail("只能给同学的校园经验反馈。",403);
  if(campus&&["browse","random"].includes(op))return fail("请从校园保留地进入。");
  let ticket;
  if(g.scope==="locked"&&!owner&&!mine){
    ticket=await hash("pass/"+me+"/"+g.secret);
    if(ticket!==b.ticket){
      const pass=clean(b.pass,64);
      if(!pass) return send({locked:true,gate:gid});
      if(await derive(pass,gid)!==g.secret) return fail("口令不对，请再试一次。",403);
    }
  }
  if(op==="toggle"){
    if(!owner) return fail("只有创建者可以暂停征集。",403);
    await run("UPDATE reserve_groves SET collecting=1-collecting WHERE id=?",gid);
    return send({ok:true});
  }
  if(op==="browse" || op==="random"){
    let where=gid==="forest"?"g.scope='public'":"g.id=?";
    const args=gid==="forest"?[]:[gid];
    if(Number.isInteger(b.category)&&b.category>=0){where+=" AND l.category=?";args.push(b.category)}
    const q=clean(b.q,48);
    if(q){where+=" AND (instr(l.recipient,?) OR instr(l.story,?) OR instr(g.title,?) OR instr(l.signature,?))";args.push(q,q,q,q)}
    const order=op==="random"?" ORDER BY random() LIMIT 1":" ORDER BY l.created DESC,l.id LIMIT 13 OFFSET ?";
    if(op!=="random") args.push(offset);
    const leaves=await all("SELECT "+fields+",substr(l.story,1,56) AS excerpt"+join+"WHERE "+where+order,...args);
    return send({grove,ticket,leaves:leaves.slice(0,12),more:leaves.length>12});
  }
  if(op==="write"){
    if(!g.collecting) return fail("这里暂停收集了。",409);
    const dest=clean(b.recipient,48),story=clean(b.story,2400),signature=clean(b.signature,24)||"匿名";
    const tape=b.audio?decode(b.audio,b.mime):null;
    if(b.audio && (!tape||!Number.isFinite(b.seconds)||b.seconds<=0||b.seconds>181)) return fail("请使用 3 分钟内、1.5 MB 以内的有效录音。");
    if(!dest||(!story&&!tape&&!(campus&&b.kind==="ask"))||!Number.isInteger(b.category)||b.category<0||b.category>(campus?9:7)) return fail("请填写标题、主题，留一段文字或录音。");
    const lid=uid(),batch=[sql("INSERT INTO reserve_leaves VALUES(?,?,?,?,?,?,?,?,?,?)",lid,gid,me,b.category,dest,signature,story,tape?b.mime:"",tape?Math.ceil(b.seconds):0,now)];
    if(campus){
      const error=await campusWrite(ctx,lid,batch);
      if(error)return fail(error);
    }
    if(tape) batch.push(sql("INSERT INTO reserve_tapes VALUES(?,?)",lid,tape));
    await db.batch(batch);
    return send({id:lid});
  }
  if(op==="read"){
    const item=await first("SELECT "+fields+",l.story"+join+" WHERE l.id=?",id);
    const replied=!!await first("SELECT 1 FROM reserve_notes WHERE leaf=? AND sender=?",id,me);
    return send({item,grove,mine,replied,ticket,campus:campus?await readCampus(ctx):undefined});
  }
  if(op==="listen"){
    const row=await first("SELECT audio,mime FROM reserve_tapes JOIN reserve_leaves ON leaf=id WHERE leaf=?",id);
    if(!row) return fail("录音不存在。",404);
    return new Response(new Uint8Array(row.audio),{headers:{...headers,"Content-Type":row.mime}});
  }
  if(op==="reply"){
    if(mine) return fail("不能给自己回信。");
    const note=clean(b.note,280);
    if(!note) return fail("请写下一句话。");
    const r=await run("INSERT OR IGNORE INTO reserve_notes VALUES(?,?,?,?,?,0)",uid(),id,me,note,now);
    return r.meta.changes?send({ok:true}):fail("你已经寄过一张纸条了。",409);
  }
  if(op==="remove"){
    if(!mine&&!owner) return fail("只有作者和保留地创建者可以移除。",403);
    if(campus)await run("DELETE FROM reserve_notes WHERE sender=?","campus/"+id);
    await run("DELETE FROM reserve_leaves WHERE id=?",id);
    return send({ok:true});
  }
  if(op==="report"||op==="flagGrove"){
    await run("INSERT OR IGNORE INTO reserve_flags VALUES(?,?,?,?)",op==="report"?"leaf":"grove",op==="report"?id:gid,me,now);
    return send({ok:true});
  }
  return fail("操作无效。");
}
