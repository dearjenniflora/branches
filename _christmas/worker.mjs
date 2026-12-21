import { wavHeader, rate, maxBytes } from "../christmas/voice-format.js";
import { directory, recordContact } from "./directory.mjs";
import { available, rememberAddress, stopAlerts, sendReplyNotice, retryMail } from "./alerts.mjs";
import { recordProgress, funnelReport } from "./funnel.mjs";
import { dailyVisit, visitorReport } from "./visitors.mjs";
import { avatarSize, isEmoji, jpegPrefix, maxAvatarLength } from "../christmas/avatar-format.js";

import { eve, dispatch, delivery } from "./eve.mjs";
import { albumPage } from "./album.mjs";

const PREFIX = "/christmas-api/";
const UUID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;
const SECRET = /^[\da-f]{64}$/;
const PAGE_SIZE = 30;
const encoder = new TextEncoder();

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const fail = (status, message) => { throw new RequestError(status, message); };
const json = (body, status = 200) => Response.json(body, { status });

export default {
  async scheduled(event, env) {
    if (event.cron === "*/10 * * * *") return retryMail(env);
    // Keep the original 11:45–12:10 UTC delivery window in one cron slot.
    const offset = event.scheduledTime - delivery;
    if (offset >= -15 * 60000 && offset < 11 * 60000) await dispatch(env);
  },
  async fetch(request, env, context) {
    const origin = request.headers.get("Origin");
    let response;
    try {
      if (origin !== env.SITE_ORIGIN) fail(403, "此来源无法访问活动接口。");
      response = request.method === "OPTIONS"
        ? new Response(null, { status: 204 })
        : await route(request, env, context);
    } catch (error) {
      if (error instanceof RequestError) {
        response = json({ error: error.message }, error.status);
      } else {
        console.error("Christmas request failed", error.name);
        response = json({ error: "服务暂时不可用，请稍后重试。" }, 500);
      }
    }
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Vary", "Origin");
    response.headers.set("X-Content-Type-Options", "nosniff");
    if (origin === env.SITE_ORIGIN) {
      response.headers.set("Access-Control-Allow-Origin", origin);
      response.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      response.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
      response.headers.set("Access-Control-Max-Age", "600");
    }
    return response;
  }
};

async function route(request, env, context) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(PREFIX)) fail(404, "找不到这个页面。");
  const parts = url.pathname.slice(PREFIX.length).split("/");
  const { method } = request;
  const ip = request.headers.get("CF-Connecting-IP") || "local";

  if (parts.length === 1 && parts[0] === "alerts") {
    if (method === "GET") return json({available:available(env)});
    if (method !== "POST") fail(405,"请打开退订页面。");
    await limit(env.WRITES,"alerts:"+ip);
    await stopAlerts(env,(await readBody(request)).code,fail);
    return json({active:false});
  }
  if (parts.length === 1 && parts[0] === "replies" && ["GET","POST"].includes(method)) {
    await limit(method === "GET" ? env.VISITS : env.WRITES, ip);
    const recipient = await returnAddress(env.DB, request, url);
    if (!recipient) fail(403, "请从寄信时的浏览器或账号查看回信。");
    if (method === "POST") {
      const { id } = await readBody(request);
      if (!Number.isSafeInteger(id) || id < 1) fail(400, "回信编号无效。");
      await env.DB.prepare("UPDATE postal_replies SET opened=1 WHERE id=? AND recipient=?").bind(id,recipient).run();
      return json({ok:true});
    }
    if (url.searchParams.has("summary")) {
      return json(await env.DB.prepare("SELECT COUNT(*) AS unread FROM postal_replies WHERE recipient=? AND opened=0")
        .bind(recipient).first());
    }
    const before = Number(url.searchParams.get("before") ?? Number.MAX_SAFE_INTEGER);
    if (!Number.isSafeInteger(before) || before < 1) fail(400, "翻页标识无效。");
    const {results} = await env.DB.prepare(`
      SELECT r.id, r.body, r.sent_at, r.opened, t.name, m.created_at AS original_date,
        CASE WHEN m.photo_only THEN '寄出了一张照片' ELSE substr(m.body,1,60) END AS original
      FROM postal_replies r JOIN messages m ON r.message_id=m.id JOIN trees t ON t.id=m.tree_id
      WHERE r.recipient=? AND r.id<? ORDER BY r.id DESC LIMIT 21
    `).bind(recipient,before).all();
    return json({letters:results.slice(0,20), nextBefore:results.length>20 ? results[19].id : null});
  }
  if (parts[0] === "account" && parts.length <= 2) {
    await limit(method === "GET" ? env.VISITS : env.WRITES, ip);
    return accountRequest(request, env, parts[1]);
  }
  if (method === "POST" && parts.length === 1 && parts[0] === "visits") {
    const { visitorId, event = "page", page, entries } = await readBody(request, 2048);
    // Extra analytics events must not consume the limit for viewing a tree.
    await limit(env.VISITS, event === "progress" ? "funnel:" + ip : ip);
    if (event === "progress") {
      await recordProgress(env.DB, await hash("postal/flow/v1/" + requireId(visitorId)), entries, fail);
      return new Response(null, {status:204});
    }
    if (!["page", "guest", "qr", "poster"].includes(event)) fail(400, "访问类型无效。");
    const writes = [];
    // Cached pages send {}. Preserve their page views without inventing a visitor.
    if (event !== "poster") writes.push(env.DB.prepare(`
      INSERT INTO visits (day, count) VALUES (date('now', '+8 hours'), 1)
      ON CONFLICT(day) DO UPDATE SET count = count + 1
    `));
    if (visitorId !== undefined || event !== "page") {
      writes.push(dailyVisit(env.DB, request, requireId(visitorId), event, page));
    }
    await env.DB.batch(writes);
    return new Response(null, { status: 204 });
  }
  if (method === "POST" && parts.length === 1 && parts[0] === "support") {
    await limit(env.SUPPORT_LETTERS, ip);
    const input = await readBody(request);
    if (!["help", "idea"].includes(input.kind)) fail(400, "请选择来信类型。");
    const body = clean(input.body, 600, "来信内容");
    const email = clean(input.email, 160, "回信邮箱", false);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, "请检查回信邮箱。");
    if (/[a-f0-9]{64}/i.test(body + " " + email) || /[?&]owner=/i.test(body)) {
      fail(400, "请先移除私人管理链接或密钥，再寄出。");
    }
    await env.DB.prepare(`
      INSERT INTO postal_support (request_id, kind, body, email) VALUES (?, ?, ?, ?)
      ON CONFLICT(request_id) DO NOTHING
    `).bind(requireId(input.requestId), input.kind, body, email).run();
    return json({ ok: true });
  }
  if (method === "POST" && parts.length === 1 && parts[0] === "trees") {
    await limit(env.WRITES, ip);
    const user = await sessionUser(env.DB, request);
    return createTree(env.DB, await readBody(request, maxAvatarLength + 8192), user);
  }
  if (parts.length === 2 && parts[0] === "admin") {
    if (method === "GET" && parts[1] === "password") {
      await limit(env.VISITS, ip);
      return json({ configured: Boolean(await adminVerifier(env.DB)) });
    }
    const password = method === "POST" && parts[1] === "password";
    if (!password && !(method === "GET" && ["stats", "stats.csv", "funnel", "visitors", "trees", "messages", "support", "accounts"].includes(parts[1]))) {
      fail(404, "找不到这个页面。");
    }
    const current = await checkAdmin(request, env, ip);
    if (password) return setAdminPassword(request, env.DB, current);
    const days = url.searchParams.get("days") || "all";
    if (!["1", "7", "30", "all"].includes(days)) fail(400, "统计范围无效。");
    const start = days === "all" ? "1970-01-01" :
      new Date(Date.now() + 8 * 3600000 - (Number(days) - 1) * 86400000).toISOString().slice(0, 10);
    if (parts[1] === "accounts") return json(await directory(env, start, url.searchParams, PAGE_SIZE, fail));
    if (parts[1] === "funnel") return json(await funnelReport(env.DB,start));
    if (parts[1] === "visitors") return json(await visitorReport(env.DB, start, url.searchParams, PAGE_SIZE, fail));
    if (["trees", "messages", "support"].includes(parts[1])) {
      return getRecords(env.DB, parts[1], start, url.searchParams);
    }
    return getStats(env.DB, parts[1] === "stats.csv", start);
  }
  if (parts[0] !== "trees" || !UUID.test(parts[1] || "") || parts.length > 3) {
    fail(404, "找不到这个页面。");
  }
  const [, id, action] = parts;
  if (method === "GET") await limit(env.VISITS, ip);
  if (action === "eve" || action === "confidant") {
    if (method !== "GET") await limit(env.WRITES, ip);
    return eve(request, env, id, action === "confidant", {getOwnedTree, bearer, clean, readBody, fail, hash, json, requireId, accountAddress});
  }
  if (method === "GET" && !action) {
    const tree = await getTree(env.DB, id);
    return json({ name: tree.name, greeting: tree.greeting, ...(tree.avatar ? { avatar: tree.avatar } : {}) });
  }
  if (action === "reply" && (method === "GET" || method === "POST")) {
    const db = env.DB;
    let input;
    if (method === "POST") {
      await limit(env.WRITES, ip);
      await sessionUser(db, request);
      input = await readBody(request);
    }
    // Legacy owners still need their original private link in addition to a login.
    await getOwnedTree(db, id, input?.legacyKey || bearer(request));
    const number = Number(url.searchParams.get("message"));
    if (!Number.isSafeInteger(number) || number < 1) fail(400, "留言编号无效。");
    let body;
    if (method === "POST") {
      body = clean(input.body, 360, "回信");
      // Never accept a destination from the tree owner. Concurrent sends cannot overwrite a letter.
      const written = await db.prepare(`
        INSERT INTO postal_replies(message_id,recipient,body)
        SELECT id,return_hash,? FROM messages WHERE tree_id=? AND id=? AND return_hash IS NOT NULL
        ON CONFLICT(message_id) DO NOTHING
      `).bind(body,id,number).run();
      if (written.meta.changes && available(env)) {
        const deliveryTask = sendReplyNotice(env,number).catch(() => console.warn("Reply alert queued"));
        if (context?.waitUntil) context.waitUntil(deliveryTask);
        else await deliveryTask;
      }
    }
    const saved = await db.prepare(`
      SELECT r.body,r.sent_at FROM messages m LEFT JOIN postal_replies r ON r.message_id=m.id
      WHERE m.tree_id=? AND m.id=? AND m.return_hash IS NOT NULL
    `).bind(id,number).first();
    if (!saved) fail(404, "这封祝福没有留下取信凭证。");
    return json({reply:saved.body ? saved : null, alreadySent:!!body && saved.body !== body});
  }
  if (method === "POST" && action === "messages") {
    await limit(env.WRITES, ip);
    const address = await accountAddress(env.DB, request);
    return saveMessage(env.DB, id, messageFields(await readBody(request)), null, address);
  }
  if (method === "POST" && action === "photo-message") {
    await limit(env.WRITES, ip);
    const address = await accountAddress(env.DB, request);
    await limit(env.PHOTO_UPLOADS, ip);
    return addMediaMessage(env, id, request, address);
  }
  if (method === "GET" && (action === "photo" || action === "voice")) {
    await getOwnedTree(env.DB, id, bearer(request));
    const messageId = Number(url.searchParams.get("message"));
    if (!Number.isSafeInteger(messageId) || messageId < 1) fail(400, "留言编号无效。");
    const row = await env.DB.prepare("SELECT photo_key,voice_key FROM messages WHERE id = ? AND tree_id = ?")
      .bind(messageId, id).first();
    if (!row) fail(404, "未找到留言。");
    const audio = action === "voice";
    const mediaKey = audio ? row.voice_key : row.photo_key;
    const file = mediaKey && await env.PHOTOS.get(mediaKey);
    if (audio) {
      if (!file) fail(404, "找不到这段语音。");
      return new Response(file.body, { headers: { "Content-Type":"audio/wav", "X-Content-Type-Options":"nosniff" } });
    }
    if (!file) fail(404, "照片不存在或已删除。");
    return new Response(file.body, { headers: { "Content-Type": "image/jpeg" } });
  }
  if (method === "GET" && (action === "album" || action === "album-status")) {
    const tree = await getOwnedTree(env.DB, id, bearer(request));
    const unlocked = Boolean(await env.DB.prepare("SELECT 1 FROM album_purchases WHERE tree_id = ?")
      .bind(id).first());
    if (action === "album-status") {
      return json({ unlocked, checkout: env.ALBUM_CHECKOUT || null });
    }
    if (!unlocked) fail(403, "这棵树尚未解锁祝福册导出。");
    const cursor = Number(url.searchParams.get("before") ?? Number.MAX_SAFE_INTEGER);
    if (!Number.isSafeInteger(cursor) || cursor < 1) fail(400, "翻页标识无效。");
    return json(await albumPage(env, tree.name, id, cursor, fail));
  }
  if (method === "GET" && action === "owner") {
    const tree = await getOwnedTree(env.DB, id, bearer(request), true);
    if (tree.eve_sent === 0 && Date.now() >= delivery) await dispatch(env,Date.now(),id);
    // Active particle scenes poll only for the newest message number.
    const since = url.searchParams.get("since");
    if (since !== null && !url.searchParams.has("before") && !url.searchParams.has("photos")) {
      const head = await env.DB.prepare("SELECT id FROM messages WHERE tree_id = ? ORDER BY id DESC LIMIT 1").bind(id).first();
      if (String(head?.id || 0) === since) return json({ unchanged: true });
    }
    const special = tree.eve_sent != null;
    const page = await getMessages(env.DB, id, url.searchParams.get("before"), false, special, url.searchParams.get("photos") === "1");
    if (special) page.hasEve = true;
    return json({ name: tree.name, ...(tree.avatar ? { avatar: tree.avatar } : {}),
      viaAccount: Boolean(tree.viaAccount), bound: Boolean(tree.bound), paid: tree.paid === 1, published: tree.published === 1, ...page });
  }
  if (method === "POST" && action === "profile") {
    await limit(env.WRITES, ip);
    await getOwnedTree(env.DB, id, bearer(request));
    const input = await readBody(request, maxAvatarLength + 8192);
    const name = clean(input.name, 30, "名字");
    const { avatar, custom } = avatarFields(input.avatar ?? "initial");
    await env.DB.prepare("UPDATE trees SET name = ?, avatar = ?, custom_avatar = ? WHERE id = ?")
      .bind(name, avatar, custom, id).run();
    return json({ saved: true });
  }
  if (method === "POST" && action === "publish") {
    await limit(env.WRITES, ip);
    await getOwnedTree(env.DB, id, bearer(request));
    const { published } = await readBody(request);
    if (typeof published !== "boolean") fail(400, "请选择分享状态。");
    const result = await env.DB.prepare(`
      UPDATE trees SET published = ? WHERE id = ?
        AND EXISTS (SELECT 1 FROM payments WHERE tree_id = trees.id)
    `).bind(Number(published), id).run();
    if (!result.meta.changes) fail(403, "此树尚未解锁。");
    return json({ published });
  }
  if (method === "GET" && action === "lights") {
    const tree = await getTree(env.DB, id);
    if (!tree.paid || !tree.published) fail(404, "这棵灯树还没有开放分享。");
    const page = await getMessages(env.DB, id, url.searchParams.get("before"), true);
    return json({ name: tree.name, ...page });
  }
  fail(404, "找不到这个页面。");
}

async function limit(binding, key) {
  const { success } = await binding.limit({ key });
  if (!success) fail(429, "操作太频繁，请一分钟后再试。");
}

function bearer(request) {
  const header = request.headers.get("Authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

async function adminVerifier(db) {
  const row = await db.prepare("SELECT verifier FROM postal_admin WHERE id = 1").first();
  return row ? row.verifier : null;
}

async function checkAdmin(request, env, ip) {
  const current = await adminVerifier(env.DB);
  const key = bearer(request);
  // The original key works only before setup. It cannot override an installed password.
  if (current === null) {
    if (!env.ADMIN_KEY) fail(503, "管理员入口尚未配置。");
    if (await equalSecret(key, env.ADMIN_KEY)) return null;
  } else if (SECRET.test(key) && await equalSecret(await hash("postal-admin:" + key), current)) {
    return current;
  }
  await limit(env.ADMIN_ATTEMPTS, ip);
  fail(401, current === null ? "原管理密钥不正确。" : "管理密码不正确或已变更，请重新登录。");
}

async function setAdminPassword(request, db, current) {
  const { action, nextKey } = await readBody(request, 512);
  if (action !== (current === null ? "setup" : "change")) fail(409, "密码状态已变更，请刷新页面。");
  if (typeof nextKey !== "string" || !SECRET.test(nextKey)) fail(400, "新密码格式无效。");
  const next = await hash("postal-admin:" + nextKey);
  if (await equalSecret(next, current)) fail(400, "新密码与当前密码相同。");
  const saved = current === null
    ? await db.prepare("INSERT INTO postal_admin(id, verifier) VALUES (1, ?) ON CONFLICT(id) DO NOTHING")
      .bind(next).run()
    : await db.prepare("UPDATE postal_admin SET verifier = ? WHERE id = 1 AND verifier = ?")
      .bind(next, current).run();
  if (!saved.meta.changes) fail(409, "密码状态已变更，请刷新页面。");
  return json({ saved: true });
}

async function equalSecret(candidate, expected) {
  if (!SECRET.test(candidate) || !SECRET.test(expected)) return false;
  const [left, right] = await Promise.all([hash(candidate), hash(expected)]);
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}

async function hash(value) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function readBody(request, maxBytes = 8192) {
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json" || !request.body) {
    fail(415, "请使用活动页面发送。");
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        fail(413, "内容太长，请缩短后重试。");
      }
      text += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(text + decoder.decode());
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch (error) {
    if (error instanceof RequestError) throw error;
  }
  fail(400, "提交的内容格式不正确。");
}

function clean(value, max, label, required = true) {
  const text = typeof value === "string" ? value.trim() : "";
  if ((required && !text) || [...text].length > max || text.includes("\0")) {
    fail(400, `请检查${label}，最多 ${max} 个字。`);
  }
  return text;
}

function requireId(value) {
  if (typeof value !== "string" || !UUID.test(value)) fail(400, "请求标识无效，请刷新后重试。");
  return value;
}

// Only accept compact, square JPEG thumbnails. Never fetch user-provided URLs.
function isThumbnail(value) {
  if (value.length > maxAvatarLength || !value.startsWith(jpegPrefix)) return false;
  const data = value.slice(jpegPrefix.length);
  if (data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return false;
  const bytes = atob(data);
  return validJpeg(bytes.length, i => bytes.charCodeAt(i), avatarSize, avatarSize);
}

function validJpeg(length, byte, min, max) {
  const word = i => byte(i) * 256 + byte(i + 1);
  if (word(0) !== 0xffd8 || word(length - 2) !== 0xffd9) return false;
  let frame = false;
  for (let i = 2; i + 4 < length; ) {
    const marker = word(i);
    const size = word(i + 2);
    if (byte(i) !== 0xff || size < 2 || i + size + 2 >= length) return false;
    if (marker === 0xffda) return frame;
    if (marker === 0xffc0 || marker === 0xffc2) {
      const height = word(i + 5), width = word(i + 7);
      if (frame || size < 8 || height < min || height > max || width < min || width > max) return false;
      frame = true;
    }
    i += size + 2;
  }
  return false;
}

function avatarFields(value) {
  if (value == null || ["initial", "pine", "snow", "star", "moon"].includes(value)) {
    return { avatar: value ?? null, custom: null };
  }
  if (typeof value === "string" && (isEmoji(value) || isThumbnail(value))) {
    return { avatar: null, custom: value };
  }
  fail(400, "请选择一个 emoji 或重新上传图片。");
}

async function sessionUser(db, request) {
  const token = bearer(request);
  const row = SECRET.test(token) && await db.prepare(
    "SELECT username FROM postal_sessions WHERE token_hash = ? AND expires > unixepoch()"
  ).bind(await hash(token)).first();
  if (!row) fail(401, "登录已过期，请重新登录。");
  return row.username;
}

function claimTree(db, id, ownerHash, username) {
  // Test and insert in the same statement so two simultaneous binds cannot both win.
  return db.prepare(`
    INSERT INTO postal_trees(tree_id, username)
    SELECT id, ? FROM trees WHERE id = ? AND owner_hash = ?
      AND NOT EXISTS (SELECT 1 FROM postal_trees WHERE username = ?)
    ON CONFLICT(tree_id) DO NOTHING
  `).bind(username, id, ownerHash, username);
}

async function bindTree(db, id, ownerKey, username) {
  if (typeof ownerKey !== "string" || !SECRET.test(ownerKey)) fail(403, "请先打开私人管理链接。");
  await claimTree(db, id, await hash(ownerKey), username).run();
  const linked = await db.prepare("SELECT 1 FROM postal_trees WHERE tree_id = ? AND username = ?")
    .bind(id, username).first();
  if (!linked) fail(409, "每个账号只能保存一棵树，每棵树只能存入一个账号。请检查账号和私人管理链接。");
}

async function accountName(login) {
  return "朋友·" + (await hash("branches/mail/v1/" + login)).slice(0, 20);
}

async function accountRequest(request, env, action) {
  const db = env.DB;
  const post = request.method === "POST";
  let token = bearer(request), username, friendNumber;
  if (post && action === "logout") {
    await db.prepare("DELETE FROM postal_sessions WHERE token_hash = ?").bind(await hash(token)).run();
    return json({ signedOut: true });
  }
  if (post && ["register","login","enter"].includes(action)) {
    const input = await readBody(request);
    const login = clean(input.username, 254, "邮箱").toLowerCase();
    if (typeof input.proof !== "string" || !SECRET.test(input.proof)) fail(400, "请检查邮箱和密码。");
    if (action !== "register" && /^[a-z0-9_\u4e00-\u9fff]{3,24}$/.test(login)) {
      username = login; // Existing accounts retain their original password salt.
    } else {
      const [local, domain, extra] = login.split("@");
      if (extra !== undefined || !local || local.length > 64 || local.startsWith(".") ||
          local.endsWith(".") || local.includes("..") || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local) ||
          !domain?.includes(".") || !domain.split(".").every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))) {
        fail(400, "请输入完整的邮箱地址。");
      }
      // Keep login identifiers separate from encrypted delivery addresses.
      username = await accountName(login);
    }
    await limit(env.WRITES, "postal:" + await hash(username));
    // Domain-separated PBKDF2 proof from the client. Only its hash is stored.
    const verifier = await hash(input.proof);
    if (action === "register" || (action === "enter" && login.includes("@"))) {
      // Each edition has its own append-only account table. Take the ordinal
      // from this insert, so simultaneous signups never share a count.
      const created = await db.prepare(`
        INSERT INTO postal_accounts(username, proof_hash) VALUES (?, ?)
        ON CONFLICT DO NOTHING RETURNING rowid AS ordinal
      `).bind(username, verifier).first();
      if (!created && action === "register") fail(409, "这个邮箱已注册，请登录或换一个邮箱。");
      friendNumber = created?.ordinal;
    }
    // A conflicting insert, including a concurrent signup, must prove the existing password.
    if (friendNumber === undefined) {
      const row = await db.prepare("SELECT proof_hash FROM postal_accounts WHERE username = ?").bind(username).first();
      if (!await equalSecret(verifier, row?.proof_hash)) fail(401, "账号或密码不正确。");
    }
    await recordContact(env,username,login).catch(() => console.warn("Directory write unavailable"));
    await rememberAddress(env,username,login).catch(() => console.warn("Mail address unavailable"));
    token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
    await db.batch([
      db.prepare("DELETE FROM postal_sessions WHERE expires <= unixepoch()"),
      db.prepare("INSERT INTO postal_sessions(token_hash, username, expires) VALUES (?, ?, unixepoch() + 2592000)")
        .bind(await hash(token), username)
    ]);
  } else if ((!action && request.method === "GET") || (post && action === "bind")) {
    username = await sessionUser(db, request);
    if (post) {
      const input = await readBody(request);
      await bindTree(db, requireId(input.id), input.ownerKey, username);
    }
  } else fail(404, "找不到这个页面。");
  const { results: trees } = await db.prepare(`
    SELECT t.id, t.name FROM postal_trees p JOIN trees t ON p.tree_id = t.id
    WHERE p.username = ? ORDER BY t.created_at
  `).bind(username).all();
  return json({ username, token, trees, friendNumber });
}

async function createTree(db, input, user) {
  const id = requireId(input.id);
  const visitorId = requireId(input.visitorId);
  if (typeof input.ownerKey !== "string" || !SECRET.test(input.ownerKey)) {
    fail(400, "管理凭证无效，请重试。");
  }
  // For new trees this is only a retry nonce, never a second login credential.
  const ownerHash = await hash("plant/" + user + "/" + input.ownerKey);
  const name = clean(input.name, 30, "树的名字");
  const greeting = clean(input.greeting, 140, "邀请语", false);
  const { avatar, custom } = avatarFields(input.avatar);
  const create = db.prepare(`
    INSERT INTO trees (id, owner_hash, visitor_id, name, greeting, avatar, custom_avatar)
    SELECT ?, ?, ?, ?, ?, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM postal_trees WHERE username = ?)
      AND NOT EXISTS (
        SELECT 1 FROM trees t LEFT JOIN postal_trees p ON p.tree_id = t.id
        WHERE t.visitor_id = ? AND p.tree_id IS NULL
      )
    ON CONFLICT(id) DO NOTHING
  `).bind(id, ownerHash, visitorId, name, greeting, avatar, custom, user, visitorId);
  // Keep the insert and account claim in one D1 transaction. Leave pre-existing
  // trees intact and accept retries only with the original tree credentials.
  const result = (await db.batch([create, claimTree(db, id, ownerHash, user)]))[0];
  if (!result.meta.changes) {
    const retry = await db.prepare(`
      SELECT 1 FROM trees t LEFT JOIN postal_trees p ON p.tree_id = t.id
      WHERE t.id = ? AND t.owner_hash = ? AND p.username = ?
    `).bind(id, ownerHash, user).first();
    if (!retry) fail(409, "每人只能创建一棵圣诞树。请登录原账号或打开私人管理链接，回到已有的树。");
  }
  return json({ id }, result.meta.changes ? 201 : 200);
}

async function getTree(db, id, inbox = false) {
  const tree = await db.prepare(`
    SELECT name, greeting, COALESCE(custom_avatar, avatar) AS avatar, owner_hash, published,
      EXISTS(SELECT 1 FROM payments WHERE tree_id = trees.id) AS paid
      ${inbox ? ", (SELECT sent FROM eve_orders WHERE tree_id=trees.id) AS eve_sent, EXISTS(SELECT 1 FROM postal_trees WHERE tree_id=trees.id) AS bound" : ""}
    FROM trees WHERE id = ?
  `).bind(id).first();
  if (!tree) fail(404, "找不到这棵树，请检查分享链接。");
  return tree;
}

async function getOwnedTree(db, id, key, inbox = false) {
  if (!SECRET.test(key)) fail(403, "请打开这棵树的私人管理链接。");
  const tree = await getTree(db, id, inbox);
  const digest = await hash(key);
  if (digest !== tree.owner_hash) {
    const linked = await db.prepare(`
      SELECT 1 FROM postal_sessions s JOIN postal_trees p ON s.username = p.username
      WHERE s.token_hash = ? AND s.expires > unixepoch() AND p.tree_id = ?
    `).bind(digest, id).first();
    if (!linked) fail(403, "请重新登录或打开这棵树的私人管理链接。");
    tree.viaAccount = true;
  }
  return tree;
}

function messageFields(input, photo = false) {
  const requestId = requireId(input.requestId);
  const visitorId = requireId(input.visitorId);
  const author = clean(input.author, 24, "署名", false) || "匿名的朋友";
  const body = clean(input.body, 360, "留言", !photo);
  return { requestId, visitorId, author, body, share: Number(Boolean(body) && input.shareOk === true), poster: Number(input.posterOk === true), personal: Number(input.posterOk === undefined) };
}

// Return mail follows the account across sessions, even with an anonymous signature.
async function accountAddress(db, request) {
  return hash("reply/account/" + await sessionUser(db, request));
}

// A legacy browser secret can still collect old replies, never send new mail.
async function returnAddress(db, request, url) {
  const mode = url.searchParams.get("return");
  if (mode === "account") return accountAddress(db, request);
  if (mode === "guest") {
    const key = bearer(request);
    if (!SECRET.test(key)) fail(403,"取信凭证无效。");
    return hash("reply/guest/" + key);
  }
  return null;
}

async function addMediaMessage(env, id, request, address) {
  const length = Number(request.headers.get("Content-Length"));
  if (!length || length > 300000 + maxBytes + 8192) fail(413, "附件太大，请重新选择。");
  if (!request.headers.get("Content-Type")?.startsWith("multipart/form-data;")) fail(415, "请使用活动页面上传。");
  const form = await request.formData().catch(() => null);
  const photo = form?.get("photo"), voice = form?.get("voice");
  if (!form || (!photo && !voice) || form.getAll("photo").length > 1 || form.getAll("voice").length > 1)
    fail(400, "每封信可以附一张照片和一段语音。");
  const fields = messageFields({
    requestId: form.get("requestId"), visitorId: form.get("visitorId"),
    author: form.get("author"), body: form.get("body"), shareOk: form.get("shareOk") === "true",
    posterOk: form.has("posterOk") ? form.get("posterOk") === "true" : undefined
  }, true);
  const prefix = id + "/" + crypto.randomUUID();
  const files = [];
  if (photo !== null) {
    if (!(photo instanceof File) || photo.type !== "image/jpeg" || !photo.size || photo.size > 300000)
      fail(400, "请选择一张有效的照片。");
    const bytes = new Uint8Array(await photo.arrayBuffer());
    if (!validJpeg(bytes.length, i => bytes[i], 1, 1600)) fail(400, "照片格式不正确，请重新选择。");
    files.push([prefix+".jpg",bytes,"image/jpeg"]);
  }
  if (voice !== null) {
    if (!(voice instanceof File) || voice.type !== "audio/wav" || voice.size < 44 + rate || voice.size > maxBytes || voice.size % 2)
      fail(400, "请录制半秒到 30 秒的语音。");
    const audio = new Uint8Array(await voice.arrayBuffer());
    if (!wavHeader(audio.length).every((b,i) => audio[i] === b)) fail(400, "录音格式有误，请重新录制。");
    files.push([prefix+".wav",audio,"audio/wav"]);
  }
  if (!await env.DB.prepare("SELECT 1 FROM trees WHERE id = ?").bind(id).first()) fail(404, "找不到这棵树。");
  const photoKey = photo ? prefix+".jpg" : null, voiceKey = voice ? prefix+".wav" : null;
  // Each attempt owns unique objects. Only remove objects known not to be referenced.
  const discard = () => Promise.all(files.map(([key]) => env.PHOTOS.delete(key)));
  try {
    for (const [key,bytes,contentType] of files) await env.PHOTOS.put(key,bytes,{httpMetadata:{contentType}});
    const response = await saveMessage(env.DB, id, fields, photoKey, address, voiceKey);
    if (response.status !== 201) await discard();
    return response;
  } catch (error) {
    const row = await env.DB.prepare("SELECT photo_key,voice_key FROM messages WHERE request_id = ?")
      .bind(fields.requestId).first();
    if (!(photoKey && row?.photo_key === photoKey || voiceKey && row?.voice_key === voiceKey)) await discard();
    throw error;
  }
}

async function saveMessage(db, id, { requestId, visitorId, author, body, share, poster, personal }, photoKey, address, voiceKey = null) {
  const result = await db.prepare(`
    INSERT INTO messages (request_id, tree_id, visitor_id, author, body, share_ok, photo_key, photo_only, return_hash, poster_ok, personal_poster, voice_key)
    SELECT ?, id, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? FROM trees WHERE id = ?
    ON CONFLICT(request_id) DO NOTHING
  `).bind(requestId, visitorId, author, body || (voiceKey ? "送来了一段语音祝福" : "送来了一张照片"), share, photoKey, Number(!body && !voiceKey), address, poster, personal, voiceKey, id).run();
  if (result.meta.changes) return json({ saved: true }, 201);
  const retry = await db.prepare(`
    SELECT 1 FROM messages WHERE request_id = ? AND tree_id = ? AND visitor_id = ?
  `).bind(requestId, id, visitorId).first();
  if (!retry) fail(404, "留言未保存，请检查分享链接后重试。");
  return json({ saved: true });
}

async function getMessages(db, id, before, publicOnly = false, special = false, photosOnly = false) {
  const cursor = before === null ? Number.MAX_SAFE_INTEGER : Number(before);
  if (!Number.isSafeInteger(cursor) || cursor < 1) fail(400, "翻页标识无效。");
  const { results } = await db.prepare(`
    SELECT id, body, created_at
      ${publicOnly ? ", author" : `, COALESCE((SELECT '匿名' || number FROM postal_anonymous WHERE message_id=messages.id), author) AS author,
        photo_key IS NOT NULL AS has_photo, voice_key IS NOT NULL AS has_voice, photo_only, poster_ok, (poster_ok OR personal_poster) AS can_make_poster,
        return_hash IS NOT NULL AS can_reply,
        EXISTS(SELECT 1 FROM postal_replies WHERE message_id=messages.id) AS replied`}
      ${special ? ", (SELECT card FROM eve_orders WHERE receipt=messages.request_id AND sent=1) AS eve_card" : ""}
    FROM messages
    WHERE tree_id = ? AND id < ? ${photosOnly ? "AND photo_key IS NOT NULL" : ""} ${publicOnly ? "AND share_ok = 1" : ""}
    ORDER BY id DESC LIMIT ?
  `).bind(id, cursor, PAGE_SIZE + 1).all();
  const messages = results.slice(0, PAGE_SIZE);
  if (special) for (const message of messages) if (!message.eve_card) delete message.eve_card;
  return { messages, nextBefore: results.length > PAGE_SIZE ? messages.at(-1).id : null };
}

// Keep private correspondence, avatar data, credentials and full share URLs out of reports.
async function getRecords(db, kind, start, params) {
  const query = (params.get("q") || "").trim();
  const offset = Number(params.get("offset") || 0);
  if (query.length > 64 || !Number.isSafeInteger(offset) || offset < 0) fail(400, "筛选条件无效。");
  if (kind === "support") {
    const { results } = await db.prepare(`
      SELECT created_at, kind, body, email FROM postal_support WHERE created_at >= ?
      ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?
    `).bind(new Date(start + "T00:00:00+08:00").toISOString(), PAGE_SIZE + 1, offset).all();
    return json({ rows: results.slice(0, PAGE_SIZE), more: results.length > PAGE_SIZE });
  }
  const exactCode = /^#[0-9a-f]{8}$/i.test(query);
  const trees = kind === "trees";
  const source = trees ? "trees t" : "messages m JOIN trees t ON t.id = m.tree_id";
  const alias = trees ? "t" : "m";
  const fields = trees
    ? `CASE WHEN t.custom_avatar LIKE 'data:%' THEN '自定义图片'
            WHEN t.custom_avatar IS NOT NULL THEN '表情'
            WHEN t.avatar IS NULL OR t.avatar = 'initial' THEN '首字'
            ELSE '预设头像' END AS avatar_type,
       (SELECT COUNT(*) FROM messages WHERE tree_id = t.id) AS received,
       (SELECT MAX(created_at) FROM messages WHERE tree_id = t.id) AS latest`
    : `m.id AS receipt, m.voice_key IS NOT NULL AS has_voice, m.photo_only, m.photo_key IS NOT NULL AS has_photo,
       CASE WHEN m.photo_only THEN 0 ELSE length(m.body) END AS characters`;
  const { results } = await db.prepare(`
    SELECT ${alias}.created_at, t.name, substr(t.id, 1, 8) AS code, ${fields}
    FROM ${source}
    WHERE ${alias}.created_at >= ?
      AND ${exactCode ? "substr(t.id, 1, 8) = lower(?)" :
        "(instr(lower(t.name), lower(?)) OR instr(substr(t.id, 1, 8), lower(?)))"}
    ORDER BY ${alias}.created_at DESC, ${alias}.id DESC LIMIT ? OFFSET ?
  `).bind(new Date(start + "T00:00:00+08:00").toISOString(),
    ...(exactCode ? [query.slice(1)] : [query, query]), PAGE_SIZE + 1, offset).all();
  return json({ rows: results.slice(0, PAGE_SIZE), more: results.length > PAGE_SIZE });
}

function withConversion(row, firstDay) {
  if (!firstDay || (row.day && row.day < firstDay)) {
    for (const key of ["visitors", "guests", "senders", "qr", "posters"]) row[key] = null;
  }
  return { ...row, conversion: row.users ? row.paid_users / row.users : 0 };
}

async function getStats(db, csv, start) {
  // Use the same events for totals and the daily breakdown, but deduplicate
  // across the full period for the totals. Only count senders who opened a form that day.
  // Combine both products first so the events UNION stays within D1's compound SELECT limit.
  const events = `
    WITH purchases AS (
      SELECT tree_id, settled_at, amount_fen FROM payments
      UNION ALL SELECT tree_id, settled_at, amount_fen FROM album_purchases
    ), events(day, visits, trees, messages, revenue_fen, participant, payer,
                browser, guest, sender, qr, posters) AS (
      SELECT day, count, 0, 0, 0, NULL, NULL, NULL, NULL, NULL, NULL, 0 FROM visits
      UNION ALL SELECT date(created_at, '+8 hours'), 0, 1, 0, 0, visitor_id, NULL, NULL, NULL, NULL, NULL, 0 FROM trees
      UNION ALL SELECT date(created_at, '+8 hours'), 0, 0, 1, 0, visitor_id, NULL, NULL, NULL, NULL, NULL, 0 FROM messages
      UNION ALL SELECT date(settled_at, '+8 hours'), 0, 0, 0, amount_fen, visitor_id, visitor_id, NULL, NULL, NULL, NULL, 0
        FROM purchases JOIN trees ON tree_id = trees.id
      UNION ALL SELECT day, 0, 0, 0, 0, NULL, NULL, a.visitor_id,
        CASE WHEN guest THEN a.visitor_id END,
        CASE WHEN guest AND EXISTS (
          SELECT 1 FROM messages m WHERE m.visitor_id = a.visitor_id
          AND m.created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', a.day, '-8 hours')
          AND m.created_at < strftime('%Y-%m-%dT%H:%M:%fZ', a.day, '+16 hours')
        ) THEN a.visitor_id END,
        CASE WHEN qr THEN a.visitor_id END, posters FROM activity_daily a
    )
    SELECT COALESCE(SUM(visits), 0) AS visits, COUNT(DISTINCT participant) AS users,
      COALESCE(SUM(trees), 0) AS trees, COALESCE(SUM(messages), 0) AS messages,
      COUNT(DISTINCT payer) AS paid_users, COALESCE(SUM(revenue_fen), 0) AS revenue_fen,
      COUNT(DISTINCT browser) AS visitors, COUNT(DISTINCT guest) AS guests,
      COUNT(DISTINCT sender) AS senders, COUNT(DISTINCT qr) AS qr, COALESCE(SUM(posters), 0) AS posters`;
  const [totals, daily, tracking] = await db.batch([
    db.prepare(events + " FROM events WHERE day >= ?").bind(start),
    db.prepare(events + ", day FROM events WHERE day >= ? GROUP BY day ORDER BY day DESC").bind(start),
    db.prepare("SELECT MIN(day) AS firstDay FROM activity_daily")
  ]);
  const { firstDay } = tracking.results[0];
  const total = withConversion(totals.results[0], firstDay);
  const rows = daily.results.map(row => withConversion(row, firstDay));
  if (!csv) return json({ total, daily: rows, firstDay });
  const lines = ["日期（北京时间）,访问量,参与用户数,圣诞树数,留言数,付费人数,收入（元）,付费转化率,访客数,海报生成,二维码访客,表单访客,送出人数,祝福送出率"];
  for (const row of [{ day: "累计", ...total }, ...rows]) {
    lines.push([
      row.day, row.visits, row.users, row.trees, row.messages, row.paid_users,
      (row.revenue_fen / 100).toFixed(2), `${(row.conversion * 100).toFixed(2)}%`,
      row.visitors, row.posters, row.qr, row.guests, row.senders,
      row.guests ? (100 * row.senders / row.guests).toFixed(1) + "%" : ""
    ].join(","));
  }
  return new Response("\uFEFF" + lines.join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="branches-christmas.csv"' }
  });
}
