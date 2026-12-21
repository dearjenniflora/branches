// An offline keepsake. No scripts, remote fonts, private URLs or owner credentials.
import { escapeText, paperStyle, heading, letter, signature } from "../christmas/album-paper.js";

function cover(name) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; media-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escapeText(name)}的圣诞祝福册 · 枝间</title>
<style>${paperStyle}</style></head><body><main>${heading(name)}`;
}

const end = signature + "</main></body></html>";

async function embedMedia(bucket, key, fail, voice = false) {
  const object = await bucket.get(key);
  if (!object) fail(409, "有附件暂时无法读取，请刷新后重新导出。");
  const bytes = new Uint8Array(await object.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  if (voice) return '<audio controls preload="none" aria-label="语音祝福" style="width:100%" src="data:audio/wav;base64,' + btoa(binary) + '"></audio>';
  return `<img alt="随信照片" src="data:image/jpeg;base64,${btoa(binary)}">`;
}

export async function albumPage(env, name, id, before, fail) {
  const { results } = await env.DB.prepare(`
    SELECT id, body, created_at, photo_key, voice_key, photo_only,
      COALESCE((SELECT '匿名' || number FROM postal_anonymous WHERE message_id=messages.id), author) AS author
    FROM messages
    WHERE tree_id = ? AND id < ? ORDER BY id DESC LIMIT 81
  `).bind(id, before).all();
  // Bound both response size and bucket reads on photo-heavy trees.
  let photos = 0, voices = 0;
  const rows = [];
  for (const row of results) {
    if (rows.length === 80 || (row.photo_key && ++photos > 4) || (row.voice_key && ++voices > 2)) break;
    rows.push(row);
  }
  const nextBefore = rows.length < results.length ? rows.at(-1).id : null;
  const letters = await Promise.all(rows.map(async row =>
    letter(row, (row.photo_key ? await embedMedia(env.PHOTOS, row.photo_key, fail) : "") +
      (row.voice_key ? await embedMedia(env.PHOTOS, row.voice_key, fail, true) : ""))));
  return {
    html: (before === Number.MAX_SAFE_INTEGER ? cover(name) : "") + letters.join("") + (nextBefore ? "" : end),
    count: rows.length, nextBefore
  };
}
