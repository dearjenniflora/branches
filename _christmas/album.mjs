// An offline keepsake. No scripts, remote fonts, private URLs or owner credentials.
function escapeText(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function cover(name) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escapeText(name)}的圣诞祝福册 · 枝间</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0a1728;color:#452c21;font:17px/1.9 "Songti SC",STSong,serif;overflow-wrap:anywhere}
main{max-width:620px;margin:auto;padding:clamp(10px,3vw,26px)}
header,article{border-radius:5px;padding:clamp(18px,6vw,42px);outline:1px solid #b28b5166;outline-offset:-7px;box-shadow:0 8px 20px #0003}
header,footer{text-align:center;color:#f6d391;letter-spacing:.16em}
header{background:radial-gradient(ellipse at top,#315044,transparent 80%),#102c27;border:1px solid #a98450}
h1{font-size:clamp(22px,6vw,32px);color:#fff3d8;margin:0;font-weight:500}
small,time,footer{font:12px/1.8 Georgia,serif;letter-spacing:.12em}
article{margin:14px 0;background:linear-gradient(105deg,#f1e3c7,#fff8e6 10%,#f6ebd3)}
time{color:#89603c;display:block;border-bottom:1px solid #ba975c66;padding-bottom:6px}
p{white-space:pre-wrap;margin:16px 0}address{text-align:right;color:#792632;font-style:normal}
img{max-width:100%;max-height:65vh;display:block;margin:14px auto;border:5px solid white;box-shadow:0 3px 12px #69431124}
@media print{body{background:white}header,footer,h1{color:#49372a;background:none}article{break-inside:avoid;box-shadow:none}img{max-height:13cm}}
</style></head><body><main><header><small>✦　枝间 · 圣诞邮局　✦</small>
<h1>圣诞祝福册</h1>致　${escapeText(name)}</header>`;
}

const end = "<footer>✦　MERRY CHRISTMAS　✦</footer></main></body></html>";

function letter(row, photo = "") {
  const when = new Date(Date.parse(row.created_at) + 28800000).toISOString().slice(0, 16).replace("T", "　");
  const sender = row.author === "匿名的朋友" ? "匿名" : row.author;
  return `<article><time>✧　${when}</time>${row.photo_only && photo ? "" : `<p>${escapeText(row.body)}</p>`}
    ${photo}<address>—— ${escapeText(sender)}</address></article>`;
}

export function sampleAlbum() {
  return cover("小满") +
    letter({ author: "阿梨", created_at: "2026-12-24T14:08:00Z", body: "第一场雪落下的时候，记得许愿。\n明年也一起去看雪吧！" }) +
    letter({ author: "匿名", created_at: "2026-12-23T12:30:00Z", body: "愿你每次推开家门，都有暖灯等你。" }) + end;
}

async function embedPhoto(bucket, key, fail) {
  const object = await bucket.get(key);
  if (!object) fail(409, "有照片暂时无法读取，请刷新后重新导出。");
  const bytes = new Uint8Array(await object.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `<img alt="随信照片" src="data:image/jpeg;base64,${btoa(binary)}">`;
}

export async function albumPage(env, name, id, before, fail) {
  const { results } = await env.DB.prepare(`
    SELECT id, body, author, created_at, photo_key, photo_only FROM messages
    WHERE tree_id = ? AND id < ? ORDER BY id DESC LIMIT 81
  `).bind(id, before).all();
  // Bound both response size and bucket reads on photo-heavy trees.
  let photos = 0;
  const rows = [];
  for (const row of results) {
    if (rows.length === 80 || (row.photo_key && ++photos > 4)) break;
    rows.push(row);
  }
  const nextBefore = rows.length < results.length ? rows.at(-1).id : null;
  const letters = await Promise.all(rows.map(async row =>
    letter(row, row.photo_key ? await embedPhoto(env.PHOTOS, row.photo_key, fail) : "")));
  return {
    html: (before === Number.MAX_SAFE_INTEGER ? cover(name) : "") + letters.join("") + (nextBefore ? "" : end),
    count: rows.length, nextBefore
  };
}
