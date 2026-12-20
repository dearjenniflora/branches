const utf = new TextEncoder();
const options = (username, iv) => ({
  name: "AES-GCM", iv, additionalData: utf.encode("postal-directory/v1/" + username)
});
async function directoryKey(env) {
  const key = env.POSTAL_DIRECTORY_KEY;
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error("Directory not configured");
  const bytes = Uint8Array.from(key.match(/../g), pair => parseInt(pair,16));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt","decrypt"]);
}
export async function sealEmail(env, username, email) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt(options(username,iv), await directoryKey(env), utf.encode(email));
  return btoa(String.fromCharCode(...iv,...new Uint8Array(bytes)));
}
async function readEmail(key, row) {
  const data = Uint8Array.from(atob(row.sealed_email), c => c.charCodeAt(0));
  const bytes = await crypto.subtle.decrypt(options(row.username,data.slice(0,12)), key, data.slice(12));
  return new TextDecoder().decode(bytes);
}
export async function recordContact(env,username,email) {
  if (!username.startsWith("朋友·") || !env.POSTAL_DIRECTORY_KEY) return;
  const value = await sealEmail(env,username,email);
  await env.DB.prepare("INSERT INTO postal_contacts(username,sealed_email) VALUES(?,?) ON CONFLICT(username) DO NOTHING")
    .bind(username,value).run();
}
function mask(address) {
  const [local,domain] = address.split("@");
  return local.slice(0,local.length > 4 ? 2 : 1) + "***@" + domain;
}

// Called only after admin authentication. A list response never contains a complete email.
export async function directory(env, start, params, limit, fail) {
  if (params.has("friend")) {
    const friend = Number(params.get("friend"));
    if (!Number.isSafeInteger(friend) || friend < 1) fail(400,"用户编号有误。");
    const row = await env.DB.prepare(`SELECT a.username,c.sealed_email FROM postal_accounts a
      JOIN postal_contacts c ON c.username=a.username WHERE a.rowid=?`).bind(friend).first();
    if (!row) fail(404,"账号尚未补记邮箱。");
    return {email:await readEmail(await directoryKey(env),row)};
  }
  const offset = Number(params.get("offset") || 0);
  if (!Number.isSafeInteger(offset) || offset < 0) fail(400,"页码有误。");
  const {results} = await env.DB.prepare(`SELECT a.rowid AS friend, a.username, c.sealed_email,
      strftime('%Y-%m-%dT%H:%M:%SZ',a.created_at,'unixepoch') AS created_at,
      (SELECT group_concat(t.name,'、') FROM postal_trees p JOIN trees t ON t.id=p.tree_id WHERE p.username=a.username) AS trees
    FROM postal_accounts a LEFT JOIN postal_contacts c ON c.username=a.username
    WHERE a.created_at>=unixepoch(?,'-8 hours') ORDER BY a.rowid DESC LIMIT ? OFFSET ?`)
    .bind(start,limit+1,offset).all();
  const key = results.some(r=>r.sealed_email) ? await directoryKey(env) : null;
  const rows = await Promise.all(results.slice(0,limit).map(async row => ({
    friend:row.friend, created_at:row.created_at, trees:row.trees,
    masked:row.sealed_email ? mask(await readEmail(key,row)) : null,
    legacy:!row.username.startsWith("朋友·")
  })));
  return {rows,more:results.length>limit};
}
