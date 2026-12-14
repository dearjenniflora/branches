const get = id => document.getElementById(id);

// Compose the current frame with its two inscriptions. Controls, private dialogs
// and camera video are separate elements and are never painted here.
function capture() {
  const tree = get("world");
  const canvas = document.createElement("canvas");
  canvas.width = tree.width;
  canvas.height = tree.height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(tree, 0, 0);
  ctx.scale(canvas.width / innerWidth, canvas.height / innerHeight);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const cx = innerWidth / 2;
  for (const id of ["title", "subtitle"]) {
    const element = get(id);
    const rect = element.getBoundingClientRect();
    if (!rect.height || !element.textContent) continue;
    const css = getComputedStyle(element);
    ctx.font = css.fontWeight + " " + css.fontSize + " " + css.fontFamily;
    if ("letterSpacing" in ctx) ctx.letterSpacing = css.letterSpacing === "normal" ? "0px" : css.letterSpacing;
    const y = rect.top + rect.height / 2;
    const gold = ctx.createLinearGradient(0, rect.top, 0, rect.bottom);
    gold.addColorStop(0, "#fffbe8");
    gold.addColorStop(.55, "#ffe2a1");
    gold.addColorStop(1, "#e0ad5c");
    ctx.fillStyle = gold;
    ctx.shadowColor = "#ffc06b66";
    ctx.shadowBlur = id === "title" ? 13 : 4;
    ctx.fillText(element.textContent, cx, y, innerWidth * .93);
    if (id === "subtitle") {
      const gap = ctx.measureText(element.textContent).width / 2 + 16;
      const len = Math.min(48, cx - gap - 14);
      if (len < 10) continue;
      for (const sign of [-1, 1]) {
        const x = cx + sign * gap;
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(x + sign * 6, y - .5, sign * len, 1);
      }
    }
  }
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(), "image/png"));
}

function installCapture() {
  const button = document.createElement("button");
  button.id = "snapshot";
  button.className = "round";
  button.type = "button";
  button.title = "一键截图";
  button.setAttribute("aria-label", "一键截图");
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h3L9.3 4h5.4L17 6.5h3a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/><path d="M18.5 9.5h.1"/></svg>`;
  get("screen").before(button);
  const style = document.createElement("style");
  style.textContent = `
    @media(max-width:400px){.top .row{gap:5px}.top .round{width:35px;height:35px}.top .branch-links{gap:5px}}
    @media(max-width:350px){.top{left:3%;right:3%}.top .round{width:32px;height:32px}.top .branch-links a{font-size:12px;letter-spacing:0}.top .branch-links a:first-child{font-size:16px}}
    #snapshot:disabled{opacity:.6}
    #tree-shot{padding:15px 12px;text-align:center}
    #tree-shot img{display:block;max-height:62vh;max-height:62dvh;max-width:100%;margin:auto;border-radius:12px;-webkit-user-select:auto;user-select:auto;-webkit-touch-callout:default}
    #tree-shot p{color:var(--cream);margin:12px 0 5px}
    #tree-shot a{color:var(--gold);padding:8px;display:inline-block;font-size:13px}
    #tree-shot .close{top:18px;right:17px;background:#06101ec9}
  `;
  document.head.append(style);
  const preview = document.createElement("dialog");
  preview.id = "tree-shot";
  preview.setAttribute("aria-label", "保存圣诞树截图");
  preview.innerHTML = `<img alt="圣诞树截图"><p role="status"></p><a download="枝间圣诞树.png">下载高清截图</a>
    <button type="button" class="close" aria-label="关闭截图"><svg><use href="#x"/></svg></button>`;
  document.body.append(preview);
  const image = preview.querySelector("img");
  const save = preview.querySelector("a");
  const status = preview.querySelector("p");
  preview.querySelector("button").onclick = () => preview.close();
  let url;
  function release() {
    if (url) URL.revokeObjectURL(url);
    url = null;
    image.removeAttribute("src");
    save.removeAttribute("href");
  }
  preview.addEventListener("close", release);
  window.addEventListener("pagehide", () => preview.close());
  button.onclick = async () => {
    if (button.disabled) return;
    button.disabled = true;
    try {
      const blob = await capture();
      if (window.postalPaused) return;
      release();
      image.hidden = save.hidden = false;
      url = URL.createObjectURL(blob);
      image.src = save.href = url;
      if (matchMedia("(pointer: coarse)").matches || /MicroMessenger|Android|iPhone|iPad/i.test(navigator.userAgent)) {
        status.innerHTML = "<strong>长按上方图片</strong>即可保存";
      } else {
        save.click();
        status.textContent = "已生成截图，若未开始下载，可点击下方保存。";
      }
    } catch {
      status.textContent = "截图暂时没有成功，请关闭后重试。";
      image.hidden = save.hidden = true;
    } finally {
      button.disabled = false;
    }
    if (!window.postalPaused && !preview.open) preview.showModal();
  };
}

export function mount(stopCamera) {
  const postal = window.frameElement?.postal;
  if (postal) {
    const back = document.querySelector(".branch-links a:last-child");
    back.textContent = "← 圣诞邮局";
    document.addEventListener("click", event => {
      const el = event.target.closest("a");
      if (!el || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const book = el.matches("#postal-free, #postal-book");
      if (!book && el !== back && !el.matches("#postbox a, #mail-choice a")) return;
      event.preventDefault();
      (book && postal.onBook ? postal.onBook : postal.onBack)();
    });
    postal.ready(active => {
      window.postalPaused = !active;
      if (!active) {
        stopCamera();
        document.querySelectorAll("dialog[open]").forEach(d => d.close());
      }
    });
  }
  installCapture();
}
