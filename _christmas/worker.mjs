import { avatarSize, isEmoji, jpegPrefix, maxAvatarLength } from "../christmas/avatar-format.js";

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
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    let response;
    try {
      if (origin !== env.SITE_ORIGIN) fail(403, "此来源无法访问活动接口。");
      response = request.method === "OPTIONS"
        ? new Response(null, { status: 204 })
        : await route(request, env);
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

async function route(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(PREFIX)) fail(404, "找不到这个页面。");
  const parts = url.pathname.slice(PREFIX.length).split("/");
  const { method } = request;
  const ip = request.headers.get("CF-Connecting-IP") || "local";

  if (method === "POST" && parts.length === 1 && parts[0] === "visits") {
    await limit(env.VISITS, ip);
    await env.DB.prepare(`
      INSERT INTO visits (day, count) VALUES (date('now', '+8 hours'), 1)
      ON CONFLICT(day) DO UPDATE SET count = count + 1
    `).run();
    return new Response(null, { status: 204 });
  }
  if (method === "POST" && parts.length === 1 && parts[0] === "trees") {
    await limit(env.WRITES, ip);
    return createTree(env.DB, await readBody(request, maxAvatarLength + 8192));
  }
  if (method === "GET" && parts.length === 2 && parts[0] === "admin" &&
      ["stats", "stats.csv"].includes(parts[1])) {
    if (!env.ADMIN_KEY) fail(503, "管理员入口尚未配置。");
    if (!await equalSecret(bearer(request), env.ADMIN_KEY)) {
      await limit(env.ADMIN_ATTEMPTS, ip);
      fail(401, "管理密钥无效。");
    }
    return getStats(env.DB, parts[1] === "stats.csv");
  }
  if (parts[0] !== "trees" || !UUID.test(parts[1] || "") || parts.length > 3) {
    fail(404, "找不到这个页面。");
  }
  const [, id, action] = parts;
  if (method === "GET") await limit(env.VISITS, ip);
  if (method === "GET" && !action) {
    const tree = await getTree(env.DB, id);
    return json({ name: tree.name, greeting: tree.greeting, ...(tree.avatar ? { avatar: tree.avatar } : {}) });
  }
  if (method === "POST" && action === "messages") {
    await limit(env.WRITES, ip);
    return saveMessage(env.DB, id, messageFields(await readBody(request)));
  }
  if (method === "POST" && action === "photo-message") {
    await limit(env.WRITES, ip);
    await limit(env.PHOTO_UPLOADS, ip);
    return addPhotoMessage(env, id, request);
  }
  if ((method === "GET" && action === "photo") || (method === "POST" && action === "remove-photo")) {
    if (method === "POST") await limit(env.WRITES, ip);
    await getOwnedTree(env.DB, id, bearer(request));
    const messageId = Number(url.searchParams.get("message"));
    if (!Number.isSafeInteger(messageId) || messageId < 1) fail(400, "留言编号无效。");
    const row = await env.DB.prepare("SELECT photo_key FROM messages WHERE id = ? AND tree_id = ?")
      .bind(messageId, id).first();
    if (!row) fail(404, "未找到留言。");
    if (method === "POST") {
      if (row.photo_key) {
        await env.PHOTOS.delete(row.photo_key);
        await env.DB.prepare(`
          UPDATE messages SET photo_key = NULL, body = CASE WHEN photo_only THEN '照片已删除' ELSE body END
          WHERE id = ? AND tree_id = ? AND photo_key = ?
        `).bind(messageId, id, row.photo_key).run();
      }
      return json({ removed: true });
    }
    const file = row.photo_key && await env.PHOTOS.get(row.photo_key);
    if (!file) fail(404, "照片不存在或已删除。");
    return new Response(file.body, { headers: { "Content-Type": "image/jpeg" } });
  }
  if (method === "GET" && action === "owner") {
    const tree = await getOwnedTree(env.DB, id, bearer(request));
    const page = await getMessages(env.DB, id, url.searchParams.get("before"));
    return json({ name: tree.name, ...(tree.avatar ? { avatar: tree.avatar } : {}),
      paid: tree.paid === 1, published: tree.published === 1, ...page });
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

async function createTree(db, input) {
  const id = requireId(input.id);
  const visitorId = requireId(input.visitorId);
  if (typeof input.ownerKey !== "string" || !SECRET.test(input.ownerKey)) {
    fail(400, "管理凭证无效，请重试。");
  }
  const ownerHash = await hash(input.ownerKey);
  const name = clean(input.name, 30, "树的名字");
  const greeting = clean(input.greeting, 140, "邀请语", false);
  const { avatar, custom } = avatarFields(input.avatar);
  const result = await db.prepare(`
    INSERT INTO trees (id, owner_hash, visitor_id, name, greeting, avatar, custom_avatar) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO NOTHING
  `).bind(id, ownerHash, visitorId, name, greeting, avatar, custom).run();
  if (!result.meta.changes) await getOwnedTree(db, id, input.ownerKey);
  return json({ id }, result.meta.changes ? 201 : 200);
}

async function getTree(db, id) {
  const tree = await db.prepare(`
    SELECT name, greeting, COALESCE(custom_avatar, avatar) AS avatar, owner_hash, published,
      EXISTS(SELECT 1 FROM payments WHERE tree_id = trees.id) AS paid
    FROM trees WHERE id = ?
  `).bind(id).first();
  if (!tree) fail(404, "找不到这棵树，请检查分享链接。");
  return tree;
}

async function getOwnedTree(db, id, key) {
  if (!SECRET.test(key)) fail(403, "请打开这棵树的私人管理链接。");
  const tree = await getTree(db, id);
  if (await hash(key) !== tree.owner_hash) fail(403, "请打开这棵树的私人管理链接。");
  return tree;
}

function messageFields(input, photo = false) {
  const requestId = requireId(input.requestId);
  const visitorId = requireId(input.visitorId);
  const author = clean(input.author, 24, "署名", false) || "匿名的朋友";
  const body = clean(input.body, 360, "留言", !photo);
  return { requestId, visitorId, author, body, share: Number(Boolean(body) && input.shareOk === true) };
}

async function addPhotoMessage(env, id, request) {
  const maxBytes = 300000;
  const length = Number(request.headers.get("Content-Length"));
  if (!length || length > maxBytes + 8192) fail(413, "照片太大，请重新选择。");
  if (!request.headers.get("Content-Type")?.startsWith("multipart/form-data;")) fail(415, "请使用活动页面上传。");
  const form = await request.formData().catch(() => null);
  const file = form?.get("photo");
  if (!(file instanceof File) || form.getAll("photo").length !== 1 || file.type !== "image/jpeg" ||
      !file.size || file.size > maxBytes) fail(400, "请选择一张有效的照片。");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!validJpeg(bytes.length, i => bytes[i], 1, 1600)) fail(400, "照片格式不正确，请重新选择。");
  const fields = messageFields({
    requestId: form.get("requestId"), visitorId: form.get("visitorId"),
    author: form.get("author"), body: form.get("body"), shareOk: form.get("shareOk") === "true"
  }, true);
  if (!await env.DB.prepare("SELECT 1 FROM trees WHERE id = ?").bind(id).first()) fail(404, "找不到这棵树。");
  // A retry gets a fresh object name so it can never replace an accepted attachment.
  const photoKey = id + "/" + crypto.randomUUID() + ".jpg";
  await env.PHOTOS.put(photoKey, bytes, { httpMetadata: { contentType: "image/jpeg" } });
  try {
    const response = await saveMessage(env.DB, id, fields, photoKey);
    if (response.status !== 201) await env.PHOTOS.delete(photoKey);
    return response;
  } catch (error) {
    // A failed response can still mean the insert committed. Never erase that photo.
    const row = await env.DB.prepare("SELECT photo_key FROM messages WHERE request_id = ?")
      .bind(fields.requestId).first();
    if (row?.photo_key !== photoKey) await env.PHOTOS.delete(photoKey);
    throw error;
  }
}

async function saveMessage(db, id, { requestId, visitorId, author, body, share }, photoKey = null) {
  const result = await db.prepare(`
    INSERT INTO messages (request_id, tree_id, visitor_id, author, body, share_ok, photo_key, photo_only)
    SELECT ?, id, ?, ?, ?, ?, ?, ? FROM trees WHERE id = ?
    ON CONFLICT(request_id) DO NOTHING
  `).bind(requestId, visitorId, author, body || "送来了一张照片", share, photoKey, Number(!body), id).run();
  if (result.meta.changes) return json({ saved: true }, 201);
  const retry = await db.prepare(`
    SELECT 1 FROM messages WHERE request_id = ? AND tree_id = ? AND visitor_id = ?
  `).bind(requestId, id, visitorId).first();
  if (!retry) fail(404, "留言未保存，请检查分享链接后重试。");
  return json({ saved: true });
}

async function getMessages(db, id, before, publicOnly = false) {
  const cursor = before === null ? Number.MAX_SAFE_INTEGER : Number(before);
  if (!Number.isSafeInteger(cursor) || cursor < 1) fail(400, "翻页标识无效。");
  const { results } = await db.prepare(`
    SELECT id, author, body, created_at
      ${publicOnly ? "" : ", photo_key IS NOT NULL AS has_photo, photo_only"}
    FROM messages
    WHERE tree_id = ? AND id < ? ${publicOnly ? "AND share_ok = 1" : ""}
    ORDER BY id DESC LIMIT ?
  `).bind(id, cursor, PAGE_SIZE + 1).all();
  const messages = results.slice(0, PAGE_SIZE);
  return { messages, nextBefore: results.length > PAGE_SIZE ? messages.at(-1).id : null };
}

function withConversion(row) {
  return { ...row, conversion: row.users ? row.paid_users / row.users : 0 };
}

async function getStats(db, csv) {
  const [totals, daily] = await db.batch([
    db.prepare(`
      SELECT
        (SELECT COALESCE(SUM(count), 0) FROM visits) AS visits,
        (SELECT COUNT(*) FROM (SELECT visitor_id FROM trees UNION SELECT visitor_id FROM messages)) AS users,
        (SELECT COUNT(*) FROM trees) AS trees,
        (SELECT COUNT(*) FROM messages) AS messages,
        (SELECT COUNT(DISTINCT visitor_id) FROM payments JOIN trees ON tree_id = trees.id) AS paid_users,
        (SELECT COALESCE(SUM(amount_fen), 0) FROM payments) AS revenue_fen
    `),
    db.prepare(`
      WITH events AS (
        SELECT day, count AS visits, 0 AS trees, 0 AS messages, 0 AS revenue_fen, NULL AS participant, NULL AS payer FROM visits
        UNION ALL SELECT date(created_at, '+8 hours'), 0, 1, 0, 0, visitor_id, NULL FROM trees
        UNION ALL SELECT date(created_at, '+8 hours'), 0, 0, 1, 0, visitor_id, NULL FROM messages
        UNION ALL SELECT date(settled_at, '+8 hours'), 0, 0, 0, amount_fen, visitor_id, visitor_id
          FROM payments JOIN trees ON tree_id = trees.id
      )
      SELECT day, SUM(visits) AS visits, COUNT(DISTINCT participant) AS users, SUM(trees) AS trees,
        SUM(messages) AS messages, COUNT(DISTINCT payer) AS paid_users, SUM(revenue_fen) AS revenue_fen
      FROM events GROUP BY day ORDER BY day DESC
    `)
  ]);
  const total = withConversion(totals.results[0]);
  const rows = daily.results.map(withConversion);
  if (!csv) return json({ total, daily: rows });
  const lines = ["日期（北京时间）,访问量,参与用户数,圣诞树数,留言数,付费人数,收入（元）,转化率"];
  for (const row of [{ day: "累计", ...total }, ...rows]) {
    lines.push([
      row.day, row.visits, row.users, row.trees, row.messages, row.paid_users,
      (row.revenue_fen / 100).toFixed(2), `${(row.conversion * 100).toFixed(2)}%`
    ].join(","));
  }
  return new Response("\uFEFF" + lines.join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="branches-christmas.csv"' }
  });
}
