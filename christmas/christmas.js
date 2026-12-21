import { voicePicker } from "./voice.js?v=1";
import { pauseVoice } from "./listen.js?v=1";
import { mountReplies, sendGreeting, writeReply } from "./replies.js?v=5";
import { particleView } from "./particles.js?v=10";
import { photoPicker, privatePhotoViewer } from "./photos.js?v=4";
import { lightTree, notice } from "./feedback.js?v=2";
import { activityLink, api, countVisit, progress, passProgress, resumeProgress, keyPattern, ownTrees, randomUuid, remember,
  isMissingTree, latestOwnerLink, postalAccount, refreshShortcuts, restoreAccountTrees, savedTrees,
  takePlantingReceipt, uuid, visitorId } from "./client.js?v=20";
import { createTreeHref, showAvatar, treeTitle } from "./profile.js?v=5";
import { treeStyles } from "./poster-config.js?v=4";

const $ = (selector, root = document) => root.querySelector(selector);
const app = $("#app");
const dateLabel = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit"
});
const params = new URLSearchParams(location.search);
// Preserve native navigation between pages. Direct visits fall back to the site home.
let backWithinView;
$(".postal-back").addEventListener("click", event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (backWithinView?.()) {
    event.preventDefault();
    return;
  }
  if (history.state?.treeView || (window.navigation?.canGoBack ?? history.length > 1)) {
    event.preventDefault();
    history.back();
  }
});

function render(html, title = "圣诞邮局") {
  document.title = title + " · 枝间";
  app.innerHTML = html;
}

function setText(selector, value) {
  $(selector).textContent = value;
}

function onSubmit(selector, action) {
  $(selector).addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $("button[type=submit]", form);
    const status = $(".form-status", form);
    if (button.disabled) return;
    status.textContent = "";
    const fields = Array.from(form.elements).filter(field => !field.disabled);
    const data = new FormData(form);
    const label = [...button.childNodes];
    fields.forEach(field => { field.disabled = true; });
    button.setAttribute("aria-busy", "true");
    button.textContent = form.id === "message-form" ? "正在寄出…" : "正在查询…";
    try {
      await action(data);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.removeAttribute("aria-busy");
      button.replaceChildren(...label);
      if (form.id === "message-form") button.firstChild.textContent = postalAccount() ? "一键送出祝福 " : "注册 / 登录后送出祝福 ";
      fields.forEach(field => { field.disabled = field.id === "author" && field.hidden; });
    }
  });
}

function artwork(container, lights = []) {
  const art = $("#tree-art").content.firstElementChild.cloneNode(true);
  $(".tree-painting", art).src = treeStyles.classic.image;
  const ornaments = $(".ornaments", art);
  const spots = [[47, 27], [57, 38], [38, 41], [46, 49], [61, 52], [30, 57], [52, 62],
    [71, 68], [40, 69], [22, 73], [61, 76], [48, 81], [76, 80], [34, 81], [54, 72]];
  spots.forEach(([left, top], index) => {
    const message = lights[index];
    if (!message) return;
    const light = document.createElement("button");
    light.className = "ornament";
    light.style.left = left + "%";
    light.style.top = top + "%";
    light.type = "button";
    light.setAttribute("aria-label", "阅读 " + message.author + " 的留言");
    light.addEventListener("click", () => {
      const card = $("#featured-message");
      $(".message-content", card).textContent = message.body;
      $(".message-author", card).textContent = "—— " + message.author;
      card.hidden = false;
      card.focus();
    });
    ornaments.append(light);
  });
  if (lights.length) art.removeAttribute("aria-hidden");
  container.replaceChildren(art);
}

function updateTreeLinks() {
  if (params.has("owner") || $("#tree-home")) return;
  const existing = latestOwnerLink();
  const footer = $(".postal-create-footer");
  const link = $("a", footer);
  link.href = existing || createTreeHref;
  link.textContent = existing ? "回到我的圣诞树" : "创建我的圣诞树";
  link.hidden = false;
  const next = $("#gift-success a");
  if (next) {
    next.href = link.href;
    next.textContent = existing ? "回到我的圣诞树" : "一键创建我的圣诞树";
  }
}

async function guest(id) {
  const path = params.get("from") === "qr" ? "qr" : "link";
  progress(path,1);
  let tree;
  try { tree = await api("trees/" + id); }
  catch (error) { progress(path,1,"loadError"); throw error; }
  render(`
    <section class="wrap gift-page">
      <header class="gift-heading">
        <div class="gift-identity">
          <span id="tree-avatar" class="tree-profile-avatar" aria-hidden="true" hidden></span>
          <div>
            <p class="eyebrow">一份圣诞邀请</p>
            <h1 id="tree-heading"></h1>
            <p id="greeting-note" class="intro" hidden></p>
          </div>
        </div>
        <button class="gift-tree postal-tree" type="button" aria-label="让树灯闪一闪"><img src="./assets/tree-stardust-stamp.webp" alt=""></button>
      </header>
      <section class="surface gift-note">
        <form id="message-form">
          <label for="message">你的圣诞祝福 <span id="message-count" aria-hidden="true"></span></label>
          <textarea id="message" name="message" rows="4" maxlength="360" placeholder="写下祝福，也可以送照片和语音"></textarea>
          <div class="photo-picker">
            <input type="file" id="photo-file" accept="image/*" hidden>
            <img id="photo-preview" alt="待发送的照片" hidden>
            <button type="button" id="choose-photo" class="plain">＋ 添加照片</button>
            <button type="button" id="clear-photo" class="plain" hidden>移除</button>
            <button type="button" id="record-voice" class="plain">录语音</button>
            <button type="button" id="choose-voice" class="plain">选录音</button>
            <input type="file" id="voice-file" accept="audio/*,.m4a,.wav,.mp3" hidden>
          </div>
          <div class="voice-preview" hidden>
            <audio controls aria-label="试听我的语音"></audio>
            <button type="button" id="clear-voice" class="plain">移除语音</button>
          </div>
          <p id="voice-status" role="status"></p>
          <div class="signature-choice" role="radiogroup" aria-label="是否匿名">
            <label><input name="signature" type="radio" value="anonymous" checked><span>匿名送出</span></label>
            <label><input name="signature" type="radio" value="signed"><span>留下署名</span></label>
          </div>
          <input id="author" name="author" aria-label="你的署名" maxlength="24" autocomplete="off" placeholder="写下你的名字" hidden disabled>
          <button type="submit" class="button">${postalAccount() ? "一键送出祝福" : "注册 / 登录后送出祝福"} <span aria-hidden="true">✦</span></button>
          <p class="form-status" role="status"></p>
        </form>
        <div id="sent" hidden>
          <p role="status">祝福已送达。</p>
          <button type="button" class="plain" id="again">再写一条</button>
        </div>
      </section>
    </section>
    <dialog id="gift-success" class="gift-dialog" aria-labelledby="gift-success-title" role="dialog" aria-modal="true">
      <svg class="delivery-mark" viewBox="0 0 200 106" aria-hidden="true">
        <g class="delivery-letter" stroke="#edc784" stroke-width="1.5" stroke-linejoin="round">
          <rect x="43" y="23" width="108" height="68" rx="5" fill="#263855"/>
          <path d="M44 89 87 52H107L150 89" fill="#30435f"/>
          <path d="M44 25 92 60Q97 64 102 60L150 25" fill="#3b4e68"/>
          <path d="M46 29H147M49 85H144" stroke-dasharray="3 4" opacity=".5"/>
        </g>
        <g class="delivery-seal" stroke="#ffd998" fill="none" stroke-width="1.5">
          <path d="M145 53q8-6 19-2t20-2m-39 10q8-6 19-2t20-2m-39 10q8-6 19-2t20-2"/>
          <circle cx="137" cy="60" r="25" fill="#873f40"/>
          <circle cx="137" cy="60" r="20" stroke-dasharray="2 2"/>
          <path d="M126 60l7 7 14-15" stroke-width="3" stroke-linecap="round"/>
        </g>
        <path class="delivery-stars" fill="#fff0bc" d="M26 28q1 10 10 11-9 1-10 11-1-10-10-11 9-1 10-11M163 7q1 9 9 10-8 1-9 10-1-9-9-10 8-1 9-10M58 4l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>
      </svg>
      <h2 id="gift-success-title">祝福已送达</h2>
      <p id="return-note" class="muted"></p>
      <a class="button"></a>
      <button type="button" class="plain" id="gift-close">留在这棵树</button>
    </dialog>
  `, treeTitle(tree));
  setText("#tree-heading", treeTitle(tree));
  showAvatar($("#tree-avatar"), tree.avatar, tree.name);
  if (tree.greeting) {
    setText("#greeting-note", tree.greeting);
    $("#greeting-note").hidden = false;
  }
  const spark = lightTree($(".gift-tree"));
  const message = $("#message");
  const authorField = $("#author");
  const syncSignature = () => {
    const signed = $("#message-form input[name=signature]:checked").value === "signed";
    authorField.hidden = authorField.disabled = !signed;
    authorField.required = signed;
    if (!signed) authorField.value = "";
  };
  $(".signature-choice").addEventListener("change", () => {
    syncSignature();
    if (!authorField.hidden) authorField.focus();
  });
  syncSignature();
  const selectedVoice = voicePicker($("#message-form"), updateCount);
  const selectedPhoto = photoPicker($("#message-form"), updateCount);
  function updateCount() {
    if (message.value.trim() || selectedPhoto() || selectedVoice()) progress(path,3,selectedPhoto() ? "photo" : undefined);
    const size = message.value.length;
    setText("#message-count", size ? size + " / " + message.maxLength : "");
    $("#message-count").classList.toggle("near-limit", message.maxLength - size < 30);
    $("#message-form").classList.toggle("has-words", Boolean(message.value.trim() || selectedPhoto() || selectedVoice()));
  }
  message.addEventListener("input", updateCount);
  updateCount();
  updateTreeLinks();
  const dialog = $("#gift-success");
  $("#gift-close").addEventListener("click", () => {
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
    $("#again").focus();
  });
  dialog.addEventListener("close", () => {
    $("#again").focus();
    spark?.();
  });

  progress(path,2);
  $("#message-form").addEventListener("invalid",()=>progress(path,0,"invalid"),true);
  $("a",dialog).addEventListener("click",()=>{
    if (!latestOwnerLink()) {
      progress(path,5,"create");
      passProgress(path,"create");
    }
  });
  countVisit(path === "qr" ? "qr" : "guest");
  let pending;
  onSubmit("#message-form", async data => {
    const signed = data.get("signature") === "signed";
    const author = signed ? String(data.get("author") || "").trim() : "";
    if (signed && !author) {
      progress(path,0,"invalid");
      throw new Error("请填写署名，或选择匿名送出。");
    }
    const body = data.get("message").trim();
    const photo = selectedPhoto();
    const voice = selectedVoice();
    if (!body && !photo && !voice) {
      progress(path,0,"invalid");
      throw new Error("文字、照片或语音，至少选一种送给朋友吧。");
    }
    progress(path,4,photo ? "photo" : undefined);
    if (!pending || pending.body !== body || pending.author !== author || pending.photo !== photo || pending.voice !== voice) {
      pending = { requestId: randomUuid(), visitorId, author, body, shareOk: false, photo, voice };
    }
    let deliveryNote;
    try {
      if (photo || voice) {
        const upload = new FormData();
        for (const field of ["requestId", "visitorId", "author", "body", "shareOk"]) {
          upload.append(field, pending[field]);
        }
        if (photo) upload.append("photo", photo, "christmas.jpg");
        if (voice) upload.append("voice", voice, "voice.wav");
        deliveryNote = await sendGreeting("trees/" + id + "/photo-message", upload);
      } else {
        deliveryNote = await sendGreeting("trees/" + id + "/messages", pending);
      }
    } catch (error) {
      progress(path,4,"error");
      throw error;
    }
    progress(path,5);
    setText("#return-note", deliveryNote);
    mountReplies($(".bar"));
    const receipt = pending.requestId;
    pending = undefined;
    $("#message-form").reset();
    syncSignature();
    updateCount();
    updateTreeLinks();
    $("#message-form").hidden = true;
    $("#sent").hidden = false;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    $("a", dialog).focus();
    const invite = location.hash.match(/^#eve=([a-f0-9]{64})$/);
    if (invite) {
      // A failed optional invitation must never turn a successful greeting into an error.
      import("./eve.js?v=6").then(m => m.afterGreeting(dialog, id, invite[1], receipt)).catch(() => {});
    }
  });
  $("#again").addEventListener("click", () => {
    $("#sent").hidden = true;
    $("#message-form").hidden = false;
    $("#message").focus();
  });
}

function setupOwnerLink(link) {
  const input = $("#owner-link");
  input.value = link.href;
  const button = $("#owner-copy");
  const label = button.textContent;
  let reset;
  button.addEventListener("click", async () => {
    const status = $(".copy-status", input.parentElement.parentElement);
    try {
      await navigator.clipboard.writeText(link.href);
      status.textContent = "";
      clearTimeout(reset);
      button.textContent = "✓ 已复制";
      button.classList.add("copied");
      notice("私人管理链接已复制，请妥善保管");
      reset = setTimeout(() => {
        button.textContent = label;
        button.classList.remove("copied");
      }, 2100);
    } catch {
      clearTimeout(reset);
      button.textContent = label;
      button.classList.remove("copied");
      input.type = "text";
      input.hidden = false;
      input.focus();
      input.select();
      status.textContent = "链接已选中，请手动复制。";
    }
  });
}

function appendMessages(list, messages) {
  for (const [index, message] of messages.entries()) {
    const item = document.createElement("li");
    item.className = "letter";
    item.style.setProperty("--arrival", Math.min(index, 5) * 55 + "ms");
    const body = document.createElement("p");
    body.textContent = message.body;
    const meta = document.createElement("div");
    const author = document.createElement("span");
    author.textContent = message.author;
    meta.append(author);
    if (message.created_at) {
      const date = document.createElement("time");
      date.dateTime = message.created_at;
      date.textContent = dateLabel.format(new Date(message.created_at));
      meta.append(date);
    }
    item.append(body, meta);
    list.append(item);
  }
}

function paginate(initial, load, display) {
  let page = initial;
  const button = $("#more");
  const status = $("#page-status");
  button.hidden = !page.nextBefore;
  display(page.messages);
  button.addEventListener("click", async () => {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    status.textContent = "正在取信…";
    try {
      page = await load(page.nextBefore);
      display(page.messages);
      button.hidden = !page.nextBefore;
      status.textContent = page.nextBefore ? "已载入更多留言。" : "已看到全部留言。";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.removeAttribute("aria-busy");
      button.disabled = false;
    }
  });
}

// Pace the visible steps without serializing image loading, drawing and encoding.
function posterMeter(section) {
  const status = $("#poster-status", section);
  const panel = $(".poster-progress", section);
  const labels = ["准备二维码…", "点亮圣诞树…", "绘制高清海报…", "打开成品…"];
  const durations = [420, 400, 360, 340];
  let frame, resolve, phase, elapsed, ready, last;
  function label() {
    status.textContent = (phase + 1) + " / 4　" + labels[phase];
  }
  function tick(now) {
    elapsed += Math.max(0, Math.min(90, now - last));
    last = now;
    const fraction = elapsed / durations[phase];
    // When the network lags, approach the boundary but never cross it early.
    const amount = ready > phase ? Math.min(1, fraction) :
      fraction < .76 ? fraction : 1 - .24 * Math.exp(-4 * (fraction - .76));
    status.style.setProperty("--stage", (phase + Math.min(ready > phase ? 1 : .99, amount)) * 25 + "%");
    if (fraction >= 1 && ready > phase) {
      if (phase === 3) {
        frame = requestAnimationFrame(() => resolve(true));
        return;
      }
      phase++;
      elapsed = 0;
      label();
    }
    frame = requestAnimationFrame(tick);
  }
  function stop(error) {
    cancelAnimationFrame(frame);
    resolve?.(false);
    resolve = null;
    status.removeAttribute("aria-busy");
    panel.hidden = !error;
    status.textContent = error || "";
  }
  return {
    start() {
      stop();
      phase = elapsed = ready = 0;
      last = performance.now();
      panel.hidden = false;
      status.style.setProperty("--stage", "0%");
      status.setAttribute("aria-busy", "true");
      label();
      frame = requestAnimationFrame(tick);
    },
    done(step) { ready = step; },
    finish() {
      ready = 4;
      return new Promise(complete => { resolve = complete; });
    },
    stop
  };
}

// Only the message numbers and read flags belong in this browser, never the letters.
function ownerMail(id, tree, load) {
  const key = "branches.christmas.mail." + id;
  const button = $("#view-blessings");
  const home = $("#tree-home");
  const stars = $(".owner-tree svg");
  const states = new Map();
  let reachedEnd = false, latest = tree, fetched = Date.now(), request, lastLights;
  function merge() {
    try {
      const stored = JSON.parse(localStorage.getItem(key));
      if (!stored) return;
      for (const [number, read] of stored.entries) {
        if (Number.isSafeInteger(number)) states.set(number, read || states.get(number) || false);
      }
      reachedEnd ||= stored.complete;
    } catch {}
  }
  function save() {
    try { localStorage.setItem(key, JSON.stringify({entries: [...states], complete: reachedEnd})); } catch {}
  }
  function unreadLabel() {
    let unread = 0;
    for (const read of states.values()) if (!read) unread++;
    if (!unread) return reachedEnd ? "" : "还有未读来信";
    return unread + (reachedEnd ? "" : "+") + " 封未读";
  }
  function renderMail() {
    const unread = unreadLabel();
    const label = "查看祝福" + (states.size ? " · " + states.size + (reachedEnd ? "" : "+") : "");
    button.textContent = label;
    button.classList.toggle("has-unread", !!unread);
    button.setAttribute("aria-label", label + (unread ? "，" + unread : ""));
    // Use the same coordinate system as the garland. Keep a soft light after reading.
    const slots = [...states.keys()].sort((a,b) => Number(states.get(a)) - Number(states.get(b)) || b - a)
      .slice(0, 30).sort((a,b) => a - b);
    const pattern = slots.map(number => states.get(number) ? "0" : "1").join("");
    if (lastLights === pattern) return;
    lastLights = pattern;
    const lights = slots.map((number, i) => {
      const row = (i * 13 + 10) % 30;
      const y = 331 + row * 21;
      const x = 500 + Math.sin(i * 2.4 + .65) * (y - 115) * .39;
      const read = states.get(number);
      return `<g class="mail-star${read ? " opened" : ""}" transform="translate(${x} ${y})">
        <g style="animation-delay:-${i * .47}s"><circle r="74" fill="url(#postal-halo)"/>
        <path d="M0-40 Q4-5 31 0 Q4 5 0 40 Q-4 5-31 0 Q-4-5 0-40Z" fill="#fffbea" stroke="#ffce6e" stroke-width="3"/></g>
      </g>`;
    });
    stars.querySelectorAll(".mail-star").forEach(el => el.remove());
    stars.insertAdjacentHTML("beforeend", lights.join(""));
  }
  function observe(page) {
    merge();
    if (!page.nextBefore) reachedEnd = true;
    else if (page === latest && !page.messages.some(m => states.has(m.id))) reachedEnd = false;
    for (const message of page.messages) if (!states.has(message.id)) states.set(message.id, false);
    save();
    renderMail();
  }
  function markRead(ids) {
    merge();
    for (const number of ids) states.set(number, true);
    save();
    renderMail();
  }
  async function refresh(activeTree = false) {
    if (request) return request;
    if (Date.now() - fetched < (activeTree ? 7000 : 15000)) return latest;
    request = load(null, activeTree ? latest.messages[0]?.id || 0 : null).then(page => {
      fetched = Date.now();
      if (page.unchanged) return latest;
      latest = page;
      observe(page);
      return page;
    }).finally(() => { request = null; });
    return request;
  }
  function checkHome() {
    if (!document.hidden && !home.hidden && !home.closest("[inert]")) {
      merge();
      renderMail();
      refresh().catch(() => {});
    }
  }
  observe(tree);
  window.addEventListener("storage", event => {
    if (event.key === key && event.newValue) { merge(); renderMail(); }
  });
  window.addEventListener("pageshow", checkHome);
  document.addEventListener("visibilitychange", checkHome);
  if (!navigator.connection?.saveData) window.setInterval(checkHome, 60000);
  return { unreadLabel, isUnread: number => !states.get(number), markRead, observe, refresh, checkHome,
    current: () => latest };
}

function recoverTree(id) {
  const signedIn = Boolean(postalAccount());
  const login = activityLink("account", "1");
  login.searchParams.set("resume", id);
  if (params.has("book")) login.searchParams.set("book", "1");
  render(`<section class="wrap surface postal-panel" id="recover-tree">
    <p class="eyebrow">✦　圣诞邮局　✦</p>
    <h1>找回我的圣诞树</h1>
    <p class="muted">${signedIn ? "当前账号没有绑定这棵树。请确认种树时使用的账号。" :
      "当前浏览器没有这棵树的有效凭证。如果存入过账号，登录原账号就能找回。"}</p>
    <a class="button" href="${login.href}">${signedIn ? "查看我的账号" : "登录找回圣诞树"}</a>
    <p class="muted">当时没登录？请用种树时的手机和浏览器打开。微信里种的树，请回微信打开。</p>
    <p class="muted">也可以直接打开收藏的完整私人管理链接。请勿把它发给别人。</p>
    <button class="plain" type="button" id="retry">重新检查</button>
  </section>`, "找回我的圣诞树");
  $("#retry").onclick = () => location.reload();
}

async function owner(id) {
  const fragment = params.has("owner") ? location.hash.slice(1) : "";
  const stored = ownTrees()[id];
  const keys = new Set([fragment, stored?.key].filter(value => keyPattern.test(value)));
  let key, tree;
  const load = (before, since = null) => api("trees/" + id + "/owner" +
    (before ? "?before=" + before : since !== null ? "?since=" + since : ""), { key });
  for (key of keys) {
    try {
      tree = await load();
      break;
    } catch (error) {
      if (error.status !== 403) throw error;
    }
  }
  if (!tree && postalAccount()) {
    const account = await restoreAccountTrees();
    if (account?.trees.some(item => item.id === id)) {
      key = account.token;
      tree = await load();
    }
  }
  if (!tree) {
    if (params.has("t")) return guest(id);
    // An old bookmark can refer to a removed tree even on a new device.
    if (!keys.size) await api("trees/" + id);
    return recoverTree(id);
  }
  $(".postal-create-footer a").hidden = true;
  countVisit();
  if (remember(id, { key, viaAccount: tree.viaAccount, bound: tree.bound, name: tree.name, avatar: tree.avatar }) && location.hash) {
    history.replaceState(null, "", location.pathname + location.search);
  }
  render(`
    <section class="wrap owner-home" id="tree-home" data-view>
      <div class="owner-identity">
        <span id="tree-avatar" class="tree-profile-avatar" aria-hidden="true" hidden></span>
        <h1 id="tree-heading"></h1>
      </div>
      <button type="button" class="owner-tree postal-tree" aria-label="让树灯闪一闪">
        <img src="./assets/tree-stardust-mobile.webp" alt="" fetchpriority="high">
      </button>
      <div class="share-actions">
        <button type="button" class="button" id="open-poster" data-open="poster-editor">生成我的分享海报</button>
        <button type="button" class="plain" id="invite-link">复制邀请链接 ↗</button>
        <div class="blessing-actions">
          <button type="button" class="button secondary" id="view-blessings" data-open="tree-particles">查看祝福</button>
          <button type="button" class="button secondary" data-open="tree-album">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>导出祝福
          </button>
        </div>
      </div>
      <nav class="owner-links" aria-label="我的圣诞树">
        <a class="plain postal-account" href="./?account=1&tree=${id}">${tree.bound ? "我的账号" : "保存到账号"}</a>
        <button type="button" class="plain" data-open="tree-settings">管理圣诞树</button>
        <a class="postal-credit" href="https://afdian.com/a/dearjenniflora" target="_blank" rel="noopener noreferrer" aria-label="在爱发电查看圣诞邮局作者 dearjenniflora 的主页（新窗口打开）"><span>作者 dearjenniflora</span>爱发电 <span aria-hidden="true">↗</span></a>
      </nav>
    </section>
    <section class="wrap poster-editor" id="poster-editor" data-view hidden>
      <div class="view-bar">
        <h2 id="poster-heading">分享海报</h2>
        <button class="plain" type="button" id="poster-edit" hidden>改昵称头像</button>
      </div>
      <div id="poster-content">
        <div class="poster-modes" hidden role="group" aria-label="选择海报用途">
          <button type="button" data-poster="message" aria-pressed="true">邀朋友写信</button>
          <button type="button" data-poster="plant" aria-pressed="false">邀朋友种树</button>
        </div>
        <div class="poster-preview">
          <div class="poster-progress">
            <p id="poster-status" role="status"></p>
            <button class="button" type="button" id="poster-reload" hidden>重新加载</button>
            <button class="button" type="button" id="poster-retry" hidden>重新生成</button>
          </div>
        </div>
        <div class="poster-controls"></div>
      </div>
    </section>
    <section class="wrap owner-page" id="tree-inbox" data-view hidden>
      <div class="view-bar">
        <button type="button" class="plain album-open" data-open="tree-album" aria-label="导出全部祝福">↓ 导出祝福</button>
        <h2>祝福册</h2>
        <button type="button" class="plain" id="close-book" hidden>合上书</button>
      </div>
      <div id="blessing-book"></div>
      <dialog id="private-photo" class="gift-dialog" aria-label="仅你可见的照片">
        <img alt="朋友送来的照片" hidden>
        <p role="status"></p>
        <button id="close-photo" type="button" class="button">收起照片</button>
      </dialog>
    </section>
    <section class="wrap owner-page surface postal-panel" id="tree-album" data-view hidden>
      <h2>圣诞祝福册</h2>
    </section>
    <section class="wrap owner-page" id="tree-settings" data-view hidden>
      <section class="surface link-panel account-options">
        <h2>保存我的祝福</h2>
        <a class="button secondary" href="./?account=1&tree=${id}">${tree.bound ? "已存入账号 · 管理账号" : postalAccount() ? "存入我的枝间账号" : "注册 / 登录 · 换设备找回圣诞树"}</a>
        <button class="button secondary" data-open="tree-inbox">翻阅全部祝福</button>
      </section>
      <section class="surface link-panel">
        <h2>保存私人管理链接</h2>
        <label for="owner-link">换设备时用它查看祝福，请勿分享给他人。</label>
        <div class="copy-row"><input id="owner-link" type="password" readonly autocomplete="off"><button type="button" class="button" id="owner-copy">复制</button></div>
        <p class="copy-status" role="status"></p>
      </section>
      <details class="surface link-panel" id="other-trees" hidden>
        <summary>切换我的圣诞树</summary>
      </details>
      <section class="surface premium" id="publish-tools" hidden>
        <div><p class="eyebrow">灯树纪念页</p><h2>把留言点成灯。</h2></div>
        <div>
          <p class="muted">公开页面仅展示已同意分享的留言。</p>
          <button type="button" class="button" id="publish"></button>
          <a id="lights-link" hidden>打开公开灯树 ↗</a>
          <p id="publish-status" role="status"></p>
        </div>
      </section>
    </section>
  `, treeTitle(tree));
  setText("#tree-heading", treeTitle(tree));
  showAvatar($("#tree-avatar"), tree.avatar, tree.name);
  if (tree.hasEve) {
    const special = document.createElement("a");
    special.className = "plain";
    special.textContent = "✦ 异世界来信 · 查看邮路";
    special.href = activityLink("eve", id);
    $(".share-actions").append(special);
  }
  const others = $("#other-trees");
  for (const [otherId, data] of savedTrees()) {
    if (otherId === id) continue;
    const link = document.createElement("a");
    link.href = activityLink("owner", otherId);
    link.textContent = data.name ? treeTitle(data) : "打开我的圣诞树";
    others.append(link);
    others.hidden = false;
  }
  const spark = lightTree($(".owner-tree"));
  const mailbox = ownerMail(id, tree, load);
  const particles = particleView({
    id, mailbox,
    onBack: () => history.back(),
    onBook: () => navigate("tree-inbox")
  });
  for (const flow of ["poster","copy","read"]) progress(flow,1);
  const createdHere = resumeProgress("plant",id,5);
  const prepareInvite = stage => { if (createdHere) progress("plant",stage); };
  if (takePlantingReceipt(id)) {
    spark?.();
    notice("你的圣诞树已种好");
  }
  const invite = activityLink("t", id);
  $("#invite-link").onclick = async () => {
    try {
      progress("copy",2);
      prepareInvite(6);
      await navigator.clipboard.writeText(invite.href);
      progress("copy",3);
      prepareInvite(7);
      notice("邀请链接已复制，发给朋友就能写祝福");
    } catch { progress("copy",2,"fallback"); window.prompt("复制邀请链接", invite.href); }
  };
  async function saveProfile(profile) {
    await api("trees/" + id + "/profile", { key, body: profile });
    Object.assign(tree, profile);
    notice("名字和头像已同步到留言页");
    remember(id, { key, viaAccount: tree.viaAccount, bound: tree.bound, ...profile });
    setText("#tree-heading", treeTitle(tree));
    document.title = treeTitle(tree) + " · 枝间";
    showAvatar($("#tree-avatar"), tree.avatar, tree.name);
  }
  let invited = false;
  function afterShare() {
    if ($("#poster-editor").hidden || document.querySelector("dialog[open]")) return;
    const flag = "postal.join-offered." + id;
    try { invited ||= localStorage.getItem(flag) === "yes"; } catch {}
    if (invited || tree.bound || postalAccount() || !ownTrees()[id]?.key) {
      history.back();
      return;
    }
    const prompt = document.createElement("dialog");
    prompt.className = "gift-dialog join-prompt";
    prompt.setAttribute("aria-labelledby", "join-heading");
    prompt.innerHTML = `
      <p class="eyebrow">✦　圣诞邮局　✦</p>
      <h2 id="join-heading">给这棵树留个地址吧</h2>
      <p>免费注册，把圣诞树和朋友的来信存进账号。换了手机，也能回来拆信。</p>
      <a class="button" href="./?account=1&tree=${id}&after=share">登录并保存圣诞树</a>
      <button type="button" class="plain">下次再说</button>`;
    document.body.append(prompt);
    prompt.querySelector("button").onclick = () => prompt.close();
    prompt.onclose = () => {
      prompt.remove();
      if (!$("#poster-editor").hidden) history.back();
    };
    prompt.showModal();
    progress("join",1);
    prompt.querySelector("button").addEventListener("click",()=>progress("join",1,"skip"));
    prompt.querySelector("a").addEventListener("click",()=>{
      progress("join",2);
      passProgress("join",id);
    });
    invited = true;
    try { localStorage.setItem(flag, "yes"); } catch {}
  }
  const editor = $("#poster-content");
  const reload = $("#poster-reload");
  const meter = posterMeter(editor);
  let posterView;
  let loading = false;
  let attempts = 0;
  async function openPoster() {
    progress("poster",2);
    prepareInvite(6);
    if (posterView) {
      editor.querySelector('[data-poster="message"]').click();
      return;
    }
    if (loading) return;
    loading = true;
    meter.start();
    reload.hidden = true;
    // Start the largest download alongside the two modules.
    const fullTree = new Image();
    fullTree.src = treeStyles.classic.full;
    let timer;
    try {
      const poster = new URL("./poster.js?v=15", import.meta.url);
      const qr = new URL("./vendor/qrcodegen.js", import.meta.url);
      if (attempts++) {
        for (const url of [poster, qr]) url.searchParams.set("retry", Date.now());
      }
      const [{ mountPoster }, { default: qrcodegen }] = await Promise.race([
        Promise.all([import(poster.href), import(qr.href)]),
        new Promise((_, reject) => { timer = setTimeout(reject, 10000); })
      ]);
      if (!editor.isConnected) return;
      posterView = mountPoster(editor, invite, tree, $("#poster-edit"), qrcodegen, saveProfile, meter, afterShare, () => prepareInvite(7));
    } catch {
      progress("poster",2,"error");
      meter.stop("海报加载失败，请检查网络后重试。");
      reload.hidden = false;
    } finally {
      clearTimeout(timer);
      loading = false;
    }
  }
  reload.addEventListener("click", openPoster);
  const root = $("#blessing-book");
  const attachPhoto = privatePhotoViewer(id, key);
  let showCover, importing, bookAttempts = 0;
  function prepareBook() {
    if (!importing) {
      const path = "./book.js?v=15" + (bookAttempts++ ? "&retry=" + Date.now() : "");
      importing = import(path).then(({ mountBook }) => {
        showCover = mountBook(root, tree, load, attachPhoto, () => {
          history.pushState({ treeView: "poster-editor" }, "");
          showView("poster-editor");
        }, mailbox, async (message, button) => {
          const {openBlessingPoster} = await import("./blessing-poster.js?v=6");
          if (!button.isConnected || button.closest("[hidden]")) return;
          openBlessingPoster(message, id, () => api("trees/" + id + "/photo?message=" + message.id, { key, photo:true }));
        }, (message, button) => writeReply(id,key,message,button),
          message => api("trees/" + id + "/voice?message=" + message.id, {key,photo:true}));
      }).catch(error => {
        importing = null;
        throw error;
      });
    }
    return importing;
  }
  async function openBook() {
    if (!showCover) {
      root.textContent = "正在取出祝福册…";
      try { await prepareBook(); }
      catch {
        root.innerHTML = '<button type="button" class="plain">祝福册加载失败，点此重试</button>';
        root.firstElementChild.onclick = openBook;
        return;
      }
    }
    showCover();
  }
  async function openAlbum() {
    try {
      const { showAlbum } = await import("./album.js?v=4");
      await showAlbum($("#tree-album"), id, key, tree.name, mailbox, load);
    } catch {
      notice("祝福册预览暂时打不开，请稍后再试。");
    }
  }
  function showView(id) {
    pauseVoice();
    if (id !== "poster-editor") document.querySelector(".join-prompt")?.close();
    notice("");
    const returningFromExport = !$("#tree-album").hidden;
    if (id === "tree-inbox") progress("read",1,"book");
    if (id === "tree-album") {
      progress("read",1,"album");
      progress("album",1);
    }
    particles.show(id === "tree-particles");
    if (id === "tree-particles") return;
    for (const panel of app.querySelectorAll("[data-view]")) panel.hidden = panel.id !== id;
    const heading = $("#" + id + " :is(h1,h2)");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    if (id === "poster-editor") openPoster();
    if (id === "tree-inbox" && !(returningFromExport && root.querySelector(".binding"))) openBook();
    if (id === "tree-album") openAlbum();
    else if (!$("#tree-album").dataset.busy) $("#tree-album").releasePreview?.();
    if (id === "tree-home") mailbox.checkHome();
  }
  backWithinView = () => {
    if (!$("#poster-editor").hidden && posterView?.back()) return true;
    if (!$("#tree-inbox").hidden && !$("#close-book").hidden) {
      $("#close-book").click();
      return true;
    }
    return false;
  };
  function navigate(id) {
    // Let the owner discover an unread special letter among friends on the original pages.
    if (id === "tree-particles" && mailbox.current().messages.some(m => m.eve_card && mailbox.isUnread(m.id))) {
      id = "tree-inbox";
    }
    history.pushState({ treeView: id }, "");
    showView(id);
  }
  for (const button of app.querySelectorAll("[data-open]")) {
    button.addEventListener("click", () => navigate(button.dataset.open));
  }
  window.addEventListener("popstate", event => showView(event.state?.treeView ||
    (params.has("book") ? "tree-inbox" : "tree-home")));
  if (history.state?.treeView) showView(history.state.treeView);
  else if (params.has("book")) showView("tree-inbox");
  if (tree.viaAccount) $("#owner-link").closest("section").hidden = true;
  else setupOwnerLink(activityLink("owner", id, key));
  const checkAccess = () => {
    if (ownTrees()[id]?.key !== key && !location.hash) {
      particles.destroy();
      app.replaceChildren();
      location.replace(ownTrees()[id] ? activityLink("owner", id) : "./?account=1");
    }
  };
  window.addEventListener("pageshow", event => { if (event.persisted) checkAccess(); });
  window.addEventListener("storage", event => { if (event.key === "branches.christmas.trees") checkAccess(); });
  if (!navigator.connection?.saveData) {
    const warmBook = () => {
      prepareBook().catch(() => {});
      const artwork = new Image();
      artwork.fetchPriority = "low";
      artwork.src = "./assets/book-wreath.svg";
      if (!/2g/.test(navigator.connection?.effectiveType || "")) particles.warm();
    };
    if (window.requestIdleCallback) window.requestIdleCallback(warmBook);
    else setTimeout(warmBook, 600);
  }
  if (!tree.paid) return;
  const publish = $("#publish");
  const link = $("#lights-link");
  link.href = activityLink("lights", id);
  link.hidden = !tree.published;
  $("#publish-tools").hidden = false;
  function label() { publish.textContent = link.hidden ? "公开灯树" : "关闭分享"; }
  label();
  publish.addEventListener("click", async () => {
    publish.disabled = true;
    setText("#publish-status", "");
    try {
      const result = await api("trees/" + id + "/publish", { key, body: { published: link.hidden } });
      link.hidden = !result.published;
      label();
    } catch (error) {
      setText("#publish-status", error.message);
    } finally { publish.disabled = false; }
  });
}

async function lights(id) {
  const load = before => api("trees/" + id + "/lights" + (before ? "?before=" + before : ""));
  const page = await load();
  render(`
    <section class="wrap hero guest lights-hero">
      <div class="hero-copy">
        <p class="eyebrow">灯树纪念页</p>
        <h1 id="tree-heading"></h1>
        <p class="intro">点亮一颗挂饰，读一张圣诞卡。</p>
        <div id="featured-message" class="letter" tabindex="-1" hidden>
          <p class="message-content"></p><span class="message-author"></span>
        </div>
      </div>
      <div class="art-slot"></div>
    </section>
    <section class="wrap inbox">
      <h2>枝头的祝福</h2>
      <p class="muted" id="empty" hidden>这里还没有公开的留言。</p>
      <ul id="letters" class="letters"></ul>
      <button type="button" class="plain" id="more" hidden>加载更多祝福</button>
      <p id="page-status" role="status"></p>
    </section>
  `, page.name || "灯树纪念页");
  setText("#tree-heading", page.name || "你收到的每一句祝福。");
  $("#empty").hidden = page.messages.length > 0;
  artwork($(".art-slot"), page.messages);
  paginate(page, load, messages => appendMessages($("#letters"), messages));
  countVisit();
}

async function start() {
  if (params.get("email") === "stop") {
    const code = location.hash.slice(1);
    render(`<section class="wrap surface postal-panel">
      <h1>关闭回信邮件提醒</h1><p>关闭后，你仍可在圣诞邮局里读到回信。</p>
      <button class="button" id="stop-alerts">确认退订</button>
      <p role="status" id="alert-status"></p><a class="plain" href="./">回到圣诞邮局</a>
    </section>`, "回信邮件提醒");
    $("#stop-alerts").onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await api("alerts",{body:{code}});
        history.replaceState(null,"",location.pathname+location.search);
        button.hidden = true;
        setText("#alert-status","已关闭回信邮件提醒。");
      } catch (error) { button.disabled = false; setText("#alert-status",error.message); }
    };
    return;
  }
  if (!params.has("account") && !params.has("admin") &&
      ["owner","t","eve","lights"].some(mode => params.has(mode))) {
    if (postalAccount()) await restoreAccountTrees().catch(() => {});
    if (!postalAccount()) {
      const { welcome } = await import("./account.js?v=13");
      await welcome();
    }
    mountReplies($(".bar"));
  }
  if (params.has("eve") && !params.has("t") && !params.has("owner")) {
    const { enter } = await import("./eve.js?v=6");
    return enter(app, params.get("eve"));
  }
  if (params.has("account")) {
    const { openAccount } = await import("./account.js?v=13");
    const current = params.get("tree");
    return openAccount(app, uuid.test(current) ? current : null, null, () => mountReplies($(".bar")));
  }
  if (params.has("admin")) {
    return location.replace("./admin/");
  }
  if (!params.has("owner") && !params.has("t")) updateTreeLinks();
  for (const [mode, view] of [["owner", owner], ["t", guest], ["lights", lights]]) {
    if (!params.has(mode)) continue;
    const id = params.get(mode);
    if (!uuid.test(id)) throw new Error("这个链接好像不完整，请重新打开分享链接。");
    if (mode === "t" && !/^#eve=[a-f0-9]{64}$/.test(location.hash)) {
      const session = postalAccount();
      if (session && !keyPattern.test(ownTrees()[id]?.key) &&
          !savedTrees().some(([, tree]) => tree.account && tree.key === session.token)) {
        // An unavailable account lookup must not prevent a friend from writing.
        await restoreAccountTrees().catch(() => {});
      }
      if (keyPattern.test(ownTrees()[id]?.key)) return owner(id);
    }
    return view(id);
  }
  if (!latestOwnerLink() && postalAccount()) await restoreAccountTrees();
  location.replace(latestOwnerLink() || createTreeHref);
}

function refreshTreeLinks() {
  if ($("#recover-tree") && keyPattern.test(ownTrees()[params.get("owner")]?.key)) return location.reload();
  if (params.has("eve")) return;
  if (params.has("account")) return location.reload();
  if (params.has("admin") || $("#tree-home")) return;
  if ($("#message-form") && !location.hash.startsWith("#eve=") && keyPattern.test(ownTrees()[params.get("t")]?.key)) {
    location.reload();
    return;
  }
  updateTreeLinks();
}
window.addEventListener("pageshow", event => { if (event.persisted) refreshTreeLinks(); });
window.addEventListener("storage", event => {
  if (event.key === "branches.christmas.trees") refreshTreeLinks();
});

window.addEventListener("hashchange", () => {
  if (params.has("owner") && keyPattern.test(location.hash.slice(1))) location.reload();
});

start().catch(async error => {
  if (isMissingTree(error) && (params.has("owner") || params.has("t"))) {
    const id = params.get("owner") || params.get("t");
    const mine = params.has("owner") || !!ownTrees()[id];
    const home = new URL(createTreeHref);
    home.searchParams.set("branch", "christmas-renew");
    const reopen = async () => location.replace(await refreshShortcuts(id) || home.href);
    let problem = "";
    if (mine) {
      try { return await reopen(); }
      catch (reason) { problem = reason.message; }
    }
    render(`<section class="wrap surface postal-panel" id="missing-tree">
      <p class="eyebrow">✦　圣诞邮局　✦</p>
      <h1>这封邀请已失效</h1>
      <p class="muted">请向朋友要一张新的邀请海报，也可以回邮局看看自己的圣诞树。</p>
      <button class="button" id="return-post">${mine || latestOwnerLink() ? "回到圣诞邮局" : "一键创建我的圣诞树"}</button>
      <p class="muted" role="status"></p>
      <button class="plain" id="retry">重试原链接</button>
    </section>`, "圣诞邮局");
    setText("#missing-tree [role=status]", problem);
    $("#retry").onclick = () => location.reload();
    const button = $("#return-post");
    button.onclick = async () => {
      button.disabled = true;
      setText("#missing-tree [role=status]", "正在检查你的圣诞树…");
      try {
        await reopen();
      } catch (reason) {
        setText("#missing-tree [role=status]", reason.message);
        button.disabled = false;
      }
    };
    return;
  }
  render(`<section class="wrap surface error"><h1>暂时打不开这页</h1>
    <p class="muted"></p><button type="button" class="button" id="retry">重试</button>
    <a class="plain" href="./?account=1">注册 / 登录</a>　<a class="plain" href="./">返回圣诞邮局</a></section>`);
  setText(".error p", error.message);
  $("#retry").addEventListener("click", () => location.reload());
});
