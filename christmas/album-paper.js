// Shared print and preview design. Only trusted markup goes in the photo slot.
export function escapeText(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export const paperStyle = `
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
`;

export function heading(name) {
  return `<header><small>✦　枝间 · 圣诞邮局　✦</small>
<h1>圣诞祝福册</h1>致　${escapeText(name)}</header>`;
}

export const signature = "<footer>✦　MERRY CHRISTMAS　✦</footer>";

export function letter(row, photo = "") {
  const when = new Date(Date.parse(row.created_at) + 28800000).toISOString().slice(0, 16).replace("T", "　");
  const sender = row.author === "匿名的朋友" ? "匿名" : row.author;
  return `<article><time>✧　${when}</time>${row.photo_only && photo ? "" : `<p>${escapeText(row.body)}</p>`}
    ${photo}<address>—— ${escapeText(sender)}</address></article>`;
}
