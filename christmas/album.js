import { api, ownTrees } from "./client.js?v=12";

export async function showAlbum(panel, id, key) {
  if (panel.dataset.busy) return;
  panel.releaseAlbum?.();
  const endpoint = "trees/" + id + "/album";
  panel.innerHTML = `<h2>圣诞祝福册</h2>
    <p class="muted">把所有来信与照片装进一册，离线也能翻阅。</p>
    <iframe sandbox title="导出效果示例，虚构来信" hidden></iframe>
    <p class="album-caption" hidden>导出示例 · 虚构来信</p>
    <div class="album-action"></div>
    <p class="form-status" role="status">正在取出样册…</p>`;
  const frame = panel.querySelector("iframe");
  const action = panel.querySelector(".album-action");
  const status = panel.querySelector(".form-status");
  let info;
  try {
    info = await api(endpoint + "-status", { key });
  } catch (error) {
    status.textContent = error.message;
    action.innerHTML = '<button class="plain">重试</button>';
    action.firstChild.onclick = () => showAlbum(panel, id, key);
    return;
  }
  if (!frame.isConnected) return;
  status.textContent = "";
  frame.srcdoc = info.sample;
  frame.hidden = panel.querySelector(".album-caption").hidden = false;
  if (!info.unlocked) {
    action.innerHTML = `<p>这棵树一次解锁，不限次数导出</p>`;
    if (info.checkout && /^https:\/\/afdian\.com\//.test(info.checkout)) {
      const buy = document.createElement("a");
      buy.className = "button";
      buy.href = info.checkout;
      buy.rel = "noopener noreferrer";
      buy.target = "_blank";
      buy.textContent = "解锁祝福册导出 ↗";
      action.append(buy);
      const refresh = document.createElement("button");
      refresh.className = "plain";
      refresh.textContent = "已购买，刷新权限";
      refresh.onclick = () => showAlbum(panel, id, key);
      action.append(refresh);
    } else {
      action.insertAdjacentHTML("beforeend", '<button class="button" disabled>解锁导出 · 即将开放</button>');
    }
    return;
  }
  action.innerHTML = `<button class="button">一键导出全部祝福</button>
    <p class="muted">已解锁 · 可反复导出最新来信<br>文件含私人内容，请妥善保管。</p>
    <a class="plain" download hidden>再次保存这份祝福册</a>`;
  const button = action.querySelector("button");
  const save = action.querySelector("a");
  let url;
  function release() {
    if (url) URL.revokeObjectURL(url);
    url = null;
    save.hidden = true;
  }
  panel.releaseAlbum = () => {
    release();
    window.removeEventListener("pagehide", release);
  };
  window.addEventListener("pagehide", release);
  button.onclick = async () => {
    release();
    button.disabled = true;
    panel.dataset.busy = "1";
    try {
      const pieces = [];
      let count = 0, before = null;
      do {
        status.textContent = count ? `已装订 ${count} 封来信…` : "正在整理所有祝福…";
        const page = await api(endpoint + (before ? "?before=" + before : ""), { key });
        if (ownTrees()[id]?.key !== key) throw new Error("请重新打开这棵树。");
        pieces.push(new Blob([page.html]));
        count += page.count;
        before = page.nextBefore;
      } while (before);
      if (!count) throw new Error("等收到第一封来信，再来导出吧。");
      url = URL.createObjectURL(new Blob(pieces, { type: "text/html;charset=utf-8" }));
      save.download = "枝间圣诞祝福册-" + new Date().toISOString().slice(0, 10) + ".html";
      save.href = url;
      save.hidden = false;
      save.click();
      status.textContent = `共 ${count} 封。下载后用浏览器打开 HTML 文件即可阅读。若微信未开始下载，请从右上角选择在浏览器打开并登录。`;
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; delete panel.dataset.busy; }
  };
}
