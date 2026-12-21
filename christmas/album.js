import { voicePlayer } from "./listen.js?v=1";
import { api, ownTrees, progress } from "./client.js?v=16";

import { paperStyle, heading, letter, signature } from "./album-paper.js";

function preview(host, id, key, name, first, load) {
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${paperStyle.replace("body{", ":host{")}
    :host{display:block;text-align:left;color-scheme:light}
    button{display:block;margin:12px auto;color:#ffdfa1;font:14px/1.6 system-ui,sans-serif;
      background:#14312f;border:1px solid #b28b5166;padding:9px 16px;border-radius:18px}
    article button{color:#71411b;background:#eee0bf}
    img{max-height:32dvh}
    .empty{text-align:center;color:#f6d391;font-size:15px}
  </style><main>${heading(name)}</main>`;
  const pages = root.querySelector("main");
  const urls = [];
  let active = true;
  const visible = "IntersectionObserver" in window && new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting || !active) continue;
      visible.unobserve(target);
      target.click();
    }
  }, { root: host });

  async function showPhoto(button, number) {
    if (!active || button.disabled) return;
    button.disabled = true;
    button.textContent = "正在取照片…";
    try {
      const blob = await api("trees/" + id + "/photo?message=" + number, { key, photo: true });
      if (!active || !button.isConnected) return;
      const image = new Image();
      image.alt = "随信照片";
      image.src = URL.createObjectURL(blob);
      urls.push(image.src);
      button.replaceWith(image);
    } catch (error) {
      button.disabled = error.status === 404;
      button.textContent = button.disabled ? "照片已删除" : "重新加载照片";
    }
  }

  function append(page) {
    for (const row of page.messages) {
      const photo = row.has_photo ? '<button type="button">查看随信照片</button>' : "";
      pages.insertAdjacentHTML("beforeend", letter(row, photo));
      if (row.has_voice) {
        const player = voicePlayer(() => api("trees/" + id + "/voice?message=" + row.id, {key,photo:true}));
        pages.lastElementChild.querySelector("address").before(player);
      }
      if (photo) {
        const button = pages.lastElementChild.querySelector("button");
        button.onclick = () => showPhoto(button, row.id);
        if (visible) visible.observe(button);
      }
    }
    if (!page.nextBefore) {
      if (!first.messages.length) pages.insertAdjacentHTML("beforeend", '<p class="empty">这里等着你的第一封来信 ✦</p>');
      pages.insertAdjacentHTML("beforeend", signature);
      return;
    }
    const more = document.createElement("button");
    more.textContent = "继续预览更早的来信";
    more.onclick = async () => {
      more.disabled = true;
      more.textContent = "正在取信…";
      try {
        const next = await load(page.nextBefore);
        if (!active) return;
        more.remove();
        append(next);
      } catch {
        more.disabled = false;
        more.textContent = "取信失败，点击重试";
      }
    };
    pages.append(more);
  }
  append(first);
  return () => {
    active = false;
    if (visible) visible.disconnect();
    for (const url of urls) URL.revokeObjectURL(url);
    host.remove();
  };
}

export async function showAlbum(panel, id, key, name, mailbox, load) {
  if (panel.dataset.busy || panel.hidden) return;
  panel.releaseAlbum?.();
  panel.releasePreview?.();
  const endpoint = "trees/" + id + "/album";
  panel.innerHTML = `<h2>圣诞祝福册</h2>
    <p class="muted">把文字、照片和语音装进一册，离线也能读和听。</p>
    <div class="album-preview" tabindex="0" role="region" aria-label="我的祝福册预览"></div>
    <p class="album-caption">导出预览 · 上下滑动翻阅</p>
    <div class="album-action"></div>
    <p class="form-status" role="status">正在整理你的来信…</p>`;
  const host = panel.querySelector(".album-preview");
  const action = panel.querySelector(".album-action");
  const status = panel.querySelector(".form-status");
  const retry = () => showAlbum(panel, id, key, name, mailbox, load);
  let info, first;
  try {
    [info, first] = await Promise.all([api(endpoint + "-status", { key }), mailbox.refresh()]);
  } catch (error) {
    if (!host.isConnected) return;
    progress("album",1,"loadError");
    status.textContent = error.message;
    action.innerHTML = '<button class="plain">重试</button>';
    action.firstChild.onclick = retry;
    return;
  }
  if (!host.isConnected || panel.hidden) return;
  status.textContent = "";
  panel.releasePreview = preview(host, id, key, name, first, load);
  progress("album",2);
  if (!first.messages.length) {
    panel.querySelector(".album-caption").textContent = "收到祝福后，就能在这里预览和导出了。";
    action.innerHTML = '<button class="button">生成我的分享海报</button>';
    action.firstChild.onclick = () => document.getElementById("open-poster").click();
    return;
  }
  if (!info.unlocked) {
    progress("album",3,"locked");
    action.innerHTML = `<p>这棵树一次解锁，不限次数导出</p>`;
    if (info.checkout && /^https:\/\/afdian\.com\//.test(info.checkout)) {
      const buy = document.createElement("a");
      buy.className = "button";
      buy.href = info.checkout;
      buy.rel = "noopener noreferrer";
      buy.target = "_blank";
      buy.textContent = "解锁祝福册导出 ↗";
      buy.onclick = () => progress("album",3,"checkout");
      action.append(buy);
      const refresh = document.createElement("button");
      refresh.className = "plain";
      refresh.textContent = "已购买，刷新权限";
      refresh.onclick = () => { progress("album",3,"refresh"); retry(); };
      action.append(refresh);
    } else {
      action.insertAdjacentHTML("beforeend", '<button class="button" disabled>解锁导出 · 即将开放</button>');
    }
    return;
  }
  progress("album",4);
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
    progress("album",5);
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
      progress("album",6);
      progress("read",1,"exported");
      status.textContent = `共 ${count} 封。下载后用浏览器打开 HTML 文件即可阅读。若微信未开始下载，请从右上角选择在浏览器打开并登录。`;
    } catch (error) { progress("album",5,"error"); status.textContent = error.message; }
    finally { button.disabled = false; delete panel.dataset.busy; }
  };
}
