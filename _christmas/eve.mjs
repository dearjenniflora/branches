import { modelEnabled, writeLetter } from "./compose.mjs";

export const delivery = Date.parse("2026-12-24T20:00:00+08:00");
const cutoff = delivery - 15 * 60000;
const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(32)),
  b => b.toString(16).padStart(2,"0")).join("");
const local = env => env.EVE_DEMO === "1" && env.SITE_ORIGIN === "http://127.0.0.1:4173";

// The form and the mailbox never return the draft. A short lease lets a later
// invocation recover from an interrupted model request without double sending.
async function prepare(env, row) {
  const db = env.DB;
  const lock = await db.prepare(`UPDATE eve_orders SET locked_until=?
    WHERE receipt=? AND draft IS NULL AND locked_until<?`)
    .bind(Date.now()+60000,row.receipt,Date.now()).run();
  if (!lock.meta.changes) return;
  const p = JSON.parse(row.profile);
  const {results} = await db.prepare("SELECT memory FROM eve_notes WHERE receipt=?").bind(row.receipt).all();
  const memories = results.map(x=>x.memory);
  const letter = await writeLetter(env,p,memories);
  const card = JSON.stringify({voice:letter.audio,memories,call:p.call,generated:letter.generated});
  await db.batch([
    db.prepare(`UPDATE eve_orders SET draft=?, card=?, profile=NULL, invite=NULL
      WHERE receipt=? AND draft IS NULL`).bind(letter.body,card,row.receipt),
    db.prepare("DELETE FROM eve_notes WHERE receipt=?").bind(row.receipt)
  ]);
}

export async function dispatch(env, now=Date.now(), id=null) {
  if (now<cutoff) return;
  const db = env.DB;
  const scope = id ? " AND tree_id=?" : "";
  const args = id ? [id] : [];
  const {results} = await db.prepare(`SELECT receipt,profile FROM eve_orders
    WHERE sent=0 AND draft IS NULL AND locked_until<? ${scope} LIMIT 8`).bind(Date.now(),...args).all();
  await Promise.all(results.map(row=>prepare(env,row)));
  if (now<delivery) return;
  const where = "sent=0 AND draft IS NOT NULL" + scope;
  await db.batch([
    db.prepare(`INSERT INTO messages(request_id,tree_id,visitor_id,author,body,created_at,share_ok)
      SELECT receipt,tree_id,'eve',sender,draft,?,0 FROM eve_orders WHERE ${where}
      ON CONFLICT(request_id) DO NOTHING`).bind(new Date(delivery).toISOString(),...args),
    db.prepare(`UPDATE eve_orders SET sent=1,draft=NULL WHERE ${where}`).bind(...args)
  ]);
}

export async function eve(request,env,id,friend,utils) {
  const {getOwnedTree,bearer,clean,readBody,fail,hash,json,requireId}=utils;
  const db=env.DB, demo=local(env);
  const closed=!demo && Date.now()>=cutoff;
  const post=request.method==="POST";
  if (!post && request.method!=="GET") fail(405,"请从邮局重新进入。");
  const address=friend && post ? await utils.accountAddress(db,request) : null;
  if (!friend) await getOwnedTree(db,id,bearer(request));
  const input=post ? await readBody(request) : {};
  const token=friend && post ? input.invite : bearer(request);
  const row=await db.prepare("SELECT receipt,invite,profile,contributions,sent,locked_until FROM eve_orders WHERE tree_id=?")
    .bind(id).first();
  if (friend) {
    if (closed || !row?.invite || row.invite!==token || row.locked_until || row.contributions>=8)
      fail(410,"共谋邀请已收起，你的普通祝福已送达。");
    const ai=JSON.parse(row.profile).ai;
    if (!post) return json({ai});
    if (input.consent!==true || input.ai!==ai) fail(400,"请确认小纸条的用途。");
    const visitor=requireId(input.visitorId);
    const contributor=await hash(row.receipt+visitor);
    const memory=clean(input.memory,120,"小纸条");
    // Verify the receipt without reading the friend's ordinary message or photo.
    const saved=await db.prepare(`INSERT INTO eve_notes(receipt,contributor,memory)
      SELECT receipt,?,? FROM eve_orders WHERE tree_id=? AND invite=? AND locked_until=0 AND contributions<8
        AND EXISTS(SELECT 1 FROM messages WHERE request_id=? AND visitor_id=? AND tree_id=? AND return_hash=?)
      ON CONFLICT(receipt,contributor) DO NOTHING`)
      .bind(contributor,memory,id,token,requireId(input.requestId),visitor,id,address).run();
    if (!saved.meta.changes) fail(409,"本次未封存。每位朋友只能留一张小纸条，请确认邀请仍有效。");
    return json({saved:true});
  }
  const granted=!!await db.prepare("SELECT 1 FROM eve_codes WHERE tree_id=?").bind(id).first();
  if (!post) return json({granted,closed,demo,ai:modelEnabled(env),delivery,
    usesAI:row?.profile ? JSON.parse(row.profile).ai : null,
    invite:closed ? null : row?.invite, count:row?.contributions || 0,
    state:row?.sent ? "sent" : row ? "waiting" : "new"});
  if (demo && input.action==="deliver" && row) {
    await dispatch(env,delivery,id);
    return json({ok:true});
  }
  if (closed || row?.sent) fail(409,"本次邮路已封存。");
  if (input.action==="cancel" && row) {
    await db.prepare("DELETE FROM eve_orders WHERE receipt=? AND locked_until=0").bind(row.receipt).run();
    return json({ok:true});
  }
  if (input.action==="rotate" && row) {
    await db.prepare("UPDATE eve_orders SET invite=? WHERE receipt=? AND locked_until=0")
      .bind(secret(),row.receipt).run();
    return json({ok:true});
  }
  if (row || input.action!=="open" || input.consent!==true || !["dream","fave","idol"].includes(input.kind))
    fail(409,"请刷新页面并确认登记信息。");
  if (input.ai===true && !modelEnabled(env)) fail(503,"AI 写信暂时不可用，请稍后重新提交。");
  const p={kind:input.kind,author:clean(input.author,24,"寄件人"),call:clean(input.call,16,"称呼"),
    story:clean(input.story,120,"小故事",false),style:input.ai===true ? clean(input.style,120,"语气",false) : "",
    ai:input.ai===true && modelEnabled(env)};
  const statements=[];
  if (!granted) {
    const digest=await hash("eve:"+clean(input.code,40,"兑换码").toUpperCase());
    statements.push(db.prepare(`UPDATE eve_codes SET tree_id=? WHERE digest=? AND tree_id IS NULL
      AND NOT EXISTS(SELECT 1 FROM eve_codes WHERE tree_id=?)`).bind(id,digest,id));
  }
  statements.push(db.prepare(`INSERT INTO eve_orders(tree_id,receipt,invite,profile,sender)
    SELECT tree_id,?,?,?,? FROM eve_codes WHERE tree_id=?
    ON CONFLICT(tree_id) DO NOTHING`).bind(crypto.randomUUID(),secret(),JSON.stringify(p),p.author,id));
  if (!(await db.batch(statements)).at(-1).meta.changes) fail(409,"兑换码无效、已用或已登记，请核对。");
  return json({ok:true},201);
}
