const encode = s => new TextEncoder().encode(s);
const random = n => crypto.getRandomValues(new Uint8Array(n));
const hex = bytes => Array.from(bytes, x => x.toString(16).padStart(2, "0")).join("");
const digest = async s => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", encode(s))));
const secret = /^[a-f0-9]{64}$/;

function settings(env) {
  try {
    const cfg = JSON.parse(env.POSTAL_MAIL);
    if (secret.test(cfg.key) && /^re_[\w-]+$/.test(cfg.api)) return cfg;
  } catch {}
}
export const available = env => !!settings(env);

async function cipher(env) {
  const raw = Uint8Array.from(settings(env).key.match(/../g), pair => parseInt(pair,16));
  return crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt","decrypt"]);
}
async function seal(env,recipient,data) {
  const iv=random(12);
  const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encode(recipient)},
    await cipher(env),encode(JSON.stringify(data)));
  return btoa(String.fromCharCode(...iv,...new Uint8Array(bytes)));
}
async function open(env,recipient,payload) {
  const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
  const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12),additionalData:encode(recipient)},
    await cipher(env),bytes.slice(12));
  return JSON.parse(new TextDecoder().decode(plain));
}

async function send(env, email, subject, text, id) {
  const response=await fetch("https://api.resend.com/emails",{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(7500),
    headers:{Authorization:"Bearer "+settings(env).api,"Content-Type":"application/json",
      "Idempotency-Key":new URL(env.SITE_ORIGIN).hostname+"-"+id},
    body:JSON.stringify({from:"枝间圣诞邮局 <snowpost@mail.dearjenniflora.com>",to:[email],subject,text})
  });
  await response.body?.cancel();
  return response.status;
}
const link=(env,action,code)=>env.SITE_ORIGIN+"/christmas/?email="+action+"#"+code;

// Only a successful email/password login or signup supplies a destination.
// Never reactivate an address that has opted out, even on another device.
export async function rememberAddress(env,user,email) {
  if (!available(env) || !user.startsWith("朋友·")) return;
  const recipient=await digest("reply/account/"+user);
  const stop=hex(random(32));
  const destination=await seal(env,recipient,{email,stop});
  await env.DB.prepare(`
    INSERT INTO postal_alerts(recipient,destination,cancellation,active)
    VALUES(?,?,?,1) ON CONFLICT(recipient) DO NOTHING
  `).bind(recipient,destination,await digest(stop)).run();
}

export async function stopAlerts(env,code,fail) {
  if (typeof code !== "string" || !secret.test(code)) fail(400,"退订链接不完整。");
  await env.DB.prepare("UPDATE postal_alerts SET active=0,destination=NULL,cancellation=NULL WHERE cancellation=?")
    .bind(await digest(code)).run();
}

async function deliver(env, id) {
  const db=env.DB;
  const lock=await db.prepare("UPDATE postal_email_jobs SET attempts=attempts+1,due=unixepoch()+600 WHERE reply_id=? AND due<=unixepoch()")
    .bind(id).run();
  if (!lock.meta.changes) return;
  const row=await db.prepare(`
    SELECT j.recipient,j.attempts,a.destination FROM postal_email_jobs j
    JOIN postal_alerts a ON a.recipient=j.recipient AND a.cancellation=j.subscription AND a.active=1
    JOIN postal_replies r ON r.id=j.reply_id AND r.opened=0
    WHERE j.reply_id=? AND unixepoch(r.sent_at)>unixepoch()-82800
  `).bind(id).first();
  if (row) {
    const {email,stop}=await open(env,row.recipient,row.destination);
    const text="你的朋友给你写了一封回信。\n\n打开枝间圣诞邮局，登录后点「我的回信」就能拆信。\n"+
      env.SITE_ORIGIN+"/christmas/?account=1\n\n信件内容和照片仅在邮局内查看。\n关闭回信提醒："+link(env,"stop",stop);
    const status=await send(env,email,"你的朋友给你写了一封回信",text,"reply-"+id).catch(()=>0);
    if ((!status || status===429 || status>=500) && row.attempts<4) return;
    if (status<200 || status>=300) console.warn("Reply notification deferred or declined",status);
  }
  await db.prepare("DELETE FROM postal_email_jobs WHERE reply_id=?").bind(id).run();
}

export async function sendReplyNotice(env, messageId) {
  if (!available(env)) return;
  const row=await env.DB.prepare("SELECT id FROM postal_replies WHERE message_id=?").bind(messageId).first();
  if (row) await deliver(env,row.id);
}
export async function retryMail(env) {
  if (!available(env)) return;
  const {results}=await env.DB.prepare("SELECT reply_id FROM postal_email_jobs WHERE due<=unixepoch() ORDER BY due LIMIT 8").all();
  for (const row of results) await deliver(env,row.reply_id).catch(()=>console.warn("Pending mail unavailable"));
}
