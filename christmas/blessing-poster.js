// Render one received letter locally. Neither the private URL nor the session key
// enters the canvas. The only optional link is built from the public tree ID.
const serif = '"Songti SC", STSong, "Noto Serif CJK SC", SimSun, serif';
const asset = path => new URL(path, import.meta.url).href;
const gold = "#f8d493", pine = "#244c40";
const waitFor = (work, ms) => {
  let timer;
  return Promise.race([work, new Promise((_, reject) => { timer = setTimeout(reject, ms); })])
    .finally(() => clearTimeout(timer));
};
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}
let artwork;
function stationery() {
  return artwork ||= Promise.all([
    waitFor(loadImage(asset("./assets/book-wreath.svg")), 2500).catch(() => null),
    (async () => {
      const face = new FontFace("LetterScript", 'url("' + asset("../wish-tree/great-vibes.woff2") + '")');
      document.fonts.add(await waitFor(face.load(), 2500));
      return true;
    })().catch(() => false)
  ]);
}

function wrap(ctx, text, width) {
  const segmenter = typeof Intl.Segmenter === "function" && new Intl.Segmenter("zh", {granularity:"grapheme"});
  const lines = [];
  for (const paragraph of text.split("\n")) {
    const chars = segmenter ? Array.from(segmenter.segment(paragraph), part => part.segment) : Array.from(paragraph);
    let line = "";
    for (const ch of chars) {
      if (line && ctx.measureText(line + ch).width > width) {
        if (/^[，。！？、；：”’）》…]/u.test(ch) && ctx.measureText(line).width <= width) {
          line += ch;
          continue;
        }
        lines.push(line);
        line = "";
      }
      line += ch;
    }
    lines.push(line);
  }
  return lines;
}

function draw(ctx, row, author, photo, qr, [wreath, script]) {
  const middle = 375;
  const text = row.photo_only ? "" : row.body.trim().replace(/\r\n?/g,"\n").replace(/\n{3,}/g,"\n\n");
  const photoHeight = !photo ? 0 : !text ? 366 : text.length > 105 ? 188 : 216;
  const photoBlock = photo ? photoHeight + (text ? 42 : 20) : 0;
  const space = 394 - (author ? 49 : 0) - photoBlock;
  let lines = [], size = 42, leading;
  if (text) {
    for (; size >= 24; size -= 2) {
      ctx.font = size + "px " + serif;
      lines = wrap(ctx, text, 520);
      leading = Math.round(size * (size >= 30 ? 1.65 : 1.48));
      if (lines.length * leading <= space || size === 24) break;
    }
    // Preserve intentional line breaks; collapse pathological one-character
    // lines only if they'd exceed the mobile canvas budget.
    if (lines.length > 28) lines = wrap(ctx, text.replace(/\s*\n\s*/g,"　"), 520);
  }
  const textHeight = text ? lines.length * leading : 0;
  const extension = Math.max(0, textHeight - space);
  const H = 1000 + extension, bottom = 812 + extension;
  const scale = Math.min(2, 3800 / H);
  ctx.canvas.width = Math.ceil(750 * scale);
  ctx.canvas.height = Math.ceil(H * scale);
  ctx.scale(scale,scale);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const label = (words, y, font, color, x = middle, w = 570) => {
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.fillText(words, x, y, w);
  };
  const star = (x,y,r,color) => {
    ctx.fillStyle=color;
    ctx.beginPath();
    for(let k=0;k<8;k++){
      const a=k*Math.PI/4, d=k%2 ? r*.27 : r;
      ctx.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d*1.23);
    }
    ctx.closePath(); ctx.fill();
  };
  const sky = ctx.createLinearGradient(0,0,0,H);
  sky.addColorStop(0,"#081329"); sky.addColorStop(.52,"#173859"); sky.addColorStop(1,"#071428");
  ctx.fillStyle=sky; ctx.fillRect(0,0,751,H+1);
  let seed=1873;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  for(let i=0;i<750;i++){
    const x=rand()*750, y=rand()*H;
    ctx.globalAlpha=.16+rand()*.7;
    if(i%21===0) star(x,y,rand()*5+1,gold);
    else {
      ctx.fillStyle="#f2f7ff"; ctx.beginPath(); ctx.arc(x,y,.4+2*rand()**3,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.globalAlpha=1; ctx.strokeStyle="#c49a62"; ctx.lineWidth=1;
  ctx.strokeRect(21,21,708,H-42);
  for(const x of [36,714]) for(const y of [37,H-37]) star(x,y,6,gold);
  const ink=ctx.createLinearGradient(82,52,604,132);
  ink.addColorStop(0,"#fff5dc"); ink.addColorStop(.55,"#ffdfa0"); ink.addColorStop(1,"#dda656");
  label("Merry Christmas",112,script?'92px LetterScript':'italic 64px Georgia,serif',ink,middle,565);
  for(const x of [78,672]) star(x,105,9,gold);
  const paper=ctx.createLinearGradient(62,220,690,bottom);
  paper.addColorStop(0,"#f7e5c3");paper.addColorStop(.46,"#fff9eb");paper.addColorStop(1,"#f8e8cc");
  ctx.shadowColor="#010817aa";ctx.shadowBlur=45;ctx.shadowOffsetY=14;
  ctx.fillStyle=paper;ctx.fillRect(62,209,626,bottom-209);
  ctx.shadowColor="transparent";ctx.shadowOffsetY=ctx.shadowBlur=0;
  ctx.strokeStyle="#ad7946";ctx.strokeRect(75,222,600,bottom-235);
  ctx.strokeStyle="#bd945f88";ctx.strokeRect(80,227,590,bottom-245);
  for(const x of [94,656]) for(const y of [241,bottom-32]) star(x,y,5,"#9e692e");
  if(wreath) ctx.drawImage(wreath,303,149,144,142);
  else star(middle,250,21,"#99352c");
  label("一 封 圣 诞 来 信",315,"600 25px "+serif,"#8b332d");
  for(const x of [174,498]) {
    ctx.fillStyle="#ba8c51";ctx.fillRect(x,315,78,1);star(x+39,315,4,"#b88746");
  }
  let y = 352 + Math.max(0,space - textHeight)/2;
  if (photo) {
    const ratio=Math.min(514/photo.naturalWidth,photoHeight/photo.naturalHeight);
    const w=photo.naturalWidth*ratio,h=photo.naturalHeight*ratio;
    const top=y+(photoHeight-h)/2;
    ctx.shadowColor="#5327154a";ctx.shadowBlur=20;ctx.shadowOffsetY=6;
    ctx.fillStyle="#fffdf5";ctx.fillRect(middle-w/2-9,top-9,w+18,h+18);
    ctx.shadowColor="transparent";ctx.shadowOffsetY=ctx.shadowBlur=0;
    ctx.drawImage(photo,middle-w/2,top,w,h);
    y+=photoBlock;
  }
  const centered=lines.length<=4;
  ctx.textAlign=centered?"center":"left";
  for (const line of lines) {
    label(line,y+leading/2,size+"px "+serif,"#392b25",centered?middle:112,544);
    y+=leading;
  }
  if(author) {
    ctx.textAlign="right";
    label("—— "+author,Math.min(y+40,bottom-57),"26px "+serif,pine,631,494);
  }
  ctx.textAlign="center";
  // A pressed wax seal folds over the bottom edge of the stationery.
  const wax=ctx.createRadialGradient(362,bottom-19,2,375,bottom,39);
  wax.addColorStop(0,"#db6551");wax.addColorStop(.63,"#a53028");wax.addColorStop(1,"#67141b");
  ctx.fillStyle=wax;ctx.beginPath();
  for(let k=0;k<74;k++){
    const a=k*2*Math.PI/74, r=36+1.5*Math.cos(7*a)+rand()*1.5;
    ctx.lineTo(middle+r*Math.cos(a),bottom+r*Math.sin(a));
  }
  ctx.closePath();ctx.fill();
  ctx.strokeStyle="#efa473";ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(middle,bottom,29,0,2*Math.PI);ctx.stroke();
  star(middle,bottom,16,"#ffdf96");
  if(qr){
    const unit=Math.floor(150/(qr.size+8)), side=unit*(qr.size+8);
    const x=189-Math.floor(side/2), top=H-102-Math.floor(side/2);
    ctx.fillStyle="#fff";ctx.fillRect(x,top,side,side);ctx.fillStyle="#071428";
    for(let j=0;j<qr.size;j++)for(let i=0;i<qr.size;i++){
      if(qr.getModule(i,j))ctx.fillRect(x+(4+i)*unit,top+(4+j)*unit,unit,unit);
    }
    label("长按扫码，给我挂个祝福",H-101,"27px "+serif,"#fff0d4",446);
    label("枝间  ·  圣诞邮局",H-59,"20px "+serif,gold,446);
  }else{
    label("枝 间  ·  圣 诞 邮 局",H-96,"26px "+serif,"#ffe6b1");
    const date=new Date(row.created_at);
    const when=Number.isFinite(+date)?new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(date).replaceAll("/"," · "):"CHRISTMAS POST";
    label(when,H-56,"18px Georgia,serif",gold);
  }
}

async function makeCode(id) {
  const {default:library} = await import("./vendor/qrcodegen.js");
  const publicPage = new URL("./", import.meta.url);
  publicPage.searchParams.set("t",id);
  publicPage.searchParams.set("from","qr");
  return library.QrCode.encodeText(publicPage.href,library.QrCode.Ecc.MEDIUM);
}

function installStyle() {
  if (document.getElementById("blessing-sheet-style")) return;
  const style = document.createElement("style");
  style.id = "blessing-sheet-style";
  style.textContent = `
    #blessing-sheet{position:fixed;inset:0;margin:auto;padding:14px 14px 18px;box-sizing:border-box;
      width:min(94vw,452px);max-height:95vh;max-height:95dvh;overflow:auto;text-align:center;
      background:linear-gradient(165deg,#162b47,#08152c);color:#fff1d2;border:1px solid #b89965;
      border-radius:20px;font:14px/1.5 system-ui,sans-serif;overscroll-behavior:contain}
    #blessing-sheet::backdrop{background:#010817cf;backdrop-filter:blur(5px)}
    #blessing-sheet [hidden]{display:none!important}
    #blessing-sheet h2{font:500 18px/36px ${serif};letter-spacing:3px;color:#ffe1a4;margin:0 0 10px}
    #blessing-sheet button{font:inherit;color:inherit;cursor:pointer;background:transparent;border:none;min-height:36px;padding:0 8px}
    #blessing-sheet [data-close]{position:absolute;right:10px;top:10px;font:26px/1 Georgia,serif;width:44px;height:44px}
    #blessing-sheet img{display:block;margin:0 auto;max-width:100%;width:auto;max-height:55vh;max-height:55dvh;
      box-shadow:0 4px 18px #0005;-webkit-touch-callout:default;-webkit-user-select:auto;user-select:auto}
    #blessing-sheet .sheet-options,#blessing-sheet .sheet-save{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:4px 15px;margin:8px 0 0}
    #blessing-sheet label{display:inline-flex;align-items:center;gap:5px;font-size:14px;margin:0;min-height:36px;color:#f9e7c6;cursor:pointer}
    #blessing-sheet input{appearance:auto;margin:0;width:17px;height:17px;min-height:0;padding:0;accent-color:#c49a59}
    #blessing-sheet p{font:13px/1.6 system-ui,sans-serif;color:#e4d6bd;margin:4px 0}
    #blessing-sheet [role=status]:empty{display:none}
    #blessing-sheet a,#blessing-sheet [data-share]{border-radius:24px;display:inline-flex;align-items:center;justify-content:center;
      font:600 14px/1.4 system-ui,sans-serif;min-height:40px;padding:0 18px;text-decoration:none;background:#f6d494;color:#392b25}
    #blessing-sheet [data-share]{color:#ffe5b4;border:1px solid #d5b57288;background:none}
    #blessing-sheet [data-retry]{text-decoration:underline}
    @media(max-height:630px){#blessing-sheet img{max-height:46vh}}
  `;
  document.head.append(style);
}

// Only the owner UI can provide the authenticated attachment loader.
export function openBlessingPoster(row, treeId, loadPhoto) {
  if (document.getElementById("blessing-sheet")) return;
  installStyle();
  const author = row.author?.trim();
  const signed = !!author && !["匿名","匿名的朋友"].includes(author);
  const onlyPhoto = Boolean(row.has_photo && row.photo_only);
  const dialog = document.createElement("dialog");
  dialog.id="blessing-sheet";
  dialog.setAttribute("aria-labelledby","blessing-sheet-title");
  dialog.innerHTML=`<h2 id="blessing-sheet-title">祝福海报</h2>
    <button type="button" data-close aria-label="关闭海报">×</button>
    <img alt="可保存的祝福海报" hidden>
    <p role="status"></p>
    <div class="sheet-options">
      <label><input type="checkbox" name="author">显示署名</label>
      <label><input type="checkbox" name="photo">随信照片</label>
      <label><input type="checkbox" name="invite">邀请二维码</label>
    </div>
    <p data-guide hidden><strong>长按上方图片</strong>保存到相册，再发朋友圈</p>
    <p data-notice>分享前，请确认朋友愿意公开这封信。</p>
    <div class="sheet-save" hidden><a download="枝间·圣诞祝福.png">下载高清海报</a>
    <button type="button" data-share hidden>分享图片</button></div>
    <button type="button" data-retry hidden>重新生成</button>`;
  const get = selector => dialog.querySelector(selector);
  const picture = get("img"), download = get("a"), status = get("[role=status]");
  const sign = get("[name=author]"), photo = get("[name=photo]"), invite = get("[name=invite]");
  const share = get("[data-share]"), retry = get("[data-retry]");
  sign.parentElement.hidden = !signed;
  photo.parentElement.hidden = !row.has_photo || onlyPhoto;
  photo.checked = onlyPhoto;
  let version = 0, attachment, file;
  function clear() {
    picture.hidden = get(".sheet-save").hidden = get("[data-guide]").hidden = share.hidden = true;
    picture.removeAttribute("src");
    download.removeAttribute("href");
    file = null;
  }
  const close = () => dialog.close();
  dialog.onclose = () => {
    version++;
    clear();
    window.removeEventListener("popstate",close);
    window.removeEventListener("pagehide",close);
    dialog.remove();
  };
  get("[data-close]").onclick = close;
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
  };
  window.addEventListener("popstate",close);
  window.addEventListener("pagehide",close);
  document.body.append(dialog);
  dialog.showModal();
  async function fetchPhoto() {
    const url = URL.createObjectURL(await loadPhoto());
    try { return await waitFor(loadImage(url),5000); }
    finally { URL.revokeObjectURL(url); }
  }
  async function render() {
    const token = ++version;
    const withPhoto = photo.checked, withCode = invite.checked;
    clear();
    retry.hidden = true;
    status.textContent = withPhoto ? "正在装裱照片…" : "正在排印祝福…";
    const canvas = document.createElement("canvas");
    try {
      const [art, img, qr] = await Promise.all([
        stationery(), withPhoto ? (attachment ||= fetchPhoto().catch(e => { attachment=null; throw e; })) : null,
        withCode ? waitFor(makeCode(treeId),8000) : null
      ]);
      if (token !== version || !dialog.open) return;
      draw(canvas.getContext("2d"), row, signed && sign.checked ? author : "", img, qr, art);
      // A real PNG in the DOM also supports WeChat's long-press menu.
      const url = canvas.toDataURL("image/png");
      if (!url.startsWith("data:image/png")) throw Error();
      picture.src = download.href = url;
      picture.hidden = get(".sheet-save").hidden = get("[data-guide]").hidden = false;
      status.textContent = "";
      if (navigator.canShare && navigator.share && canvas.toBlob && window.File) {
        canvas.toBlob(blob => {
          if (!blob || token !== version || !dialog.open) return;
          try {
            file = new File([blob],download.download,{type:"image/png"});
            share.hidden = !navigator.canShare({files:[file]});
          } catch { share.hidden=true; }
        },"image/png");
      }
    } catch {
      if (token !== version) return;
      status.textContent = "海报暂时没生成，请检查网络后重试。";
      retry.hidden = false;
    } finally { canvas.width=canvas.height=1; }
  }
  share.onclick = async () => {
    if (!file) return;
    try { await navigator.share({files:[file]}); }
    catch (e) { if (e.name !== "AbortError") status.textContent="可以长按图片保存后分享。"; }
  };
  retry.onclick = dialog.onchange = render;
  render();
}
