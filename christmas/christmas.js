import { photoPicker, privatePhotoViewer } from "./photos.js?v=2";
import { lightTree, notice } from "./feedback.js?v=2";
import { activityLink, api, countVisit, keyPattern, ownTrees, randomUuid, remember,
  latestOwnerLink, savedTrees, takePlantingReceipt, uuid, visitorId } from "./client.js?v=10";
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
  footer.hidden = false;
  const next = $("#gift-success a");
  if (next) {
    next.href = link.href;
    next.textContent = existing ? "回到我的圣诞树" : "一键创建我的圣诞树";
  }
}

async function guest(id) {
  const tree = await api("trees/" + id);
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
          <textarea id="message" name="message" rows="4" maxlength="360" placeholder="写下祝福，也可以只送一张照片"></textarea>
          <div class="photo-picker">
            <input type="file" id="photo-file" accept="image/*" hidden>
            <img id="photo-preview" alt="待发送的照片" hidden>
            <button type="button" id="choose-photo" class="plain">＋ 添加照片</button>
            <button type="button" id="clear-photo" class="plain" hidden>移除</button>
          </div>
          <p class="muted gift-privacy">祝福和照片仅树主人可见。</p>
          <div class="signature-choice" role="radiogroup" aria-label="是否匿名">
            <label><input name="signature" type="radio" value="anonymous" checked><span>匿名送出</span></label>
            <label><input name="signature" type="radio" value="signed"><span>留下署名</span></label>
          </div>
          <input id="author" name="author" aria-label="你的署名" maxlength="24" autocomplete="off" placeholder="写下你的名字" hidden disabled>
          <button type="submit" class="button">一键送出祝福 <span aria-hidden="true">✦</span></button>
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
  const selectedPhoto = photoPicker($("#message-form"), updateCount);
  function updateCount() {
    const size = message.value.length;
    setText("#message-count", size ? size + " / " + message.maxLength : "");
    $("#message-count").classList.toggle("near-limit", message.maxLength - size < 30);
    $("#message-form").classList.toggle("has-words", Boolean(message.value.trim() || selectedPhoto()));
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

  countVisit();
  let pending;
  onSubmit("#message-form", async data => {
    const signed = data.get("signature") === "signed";
    const author = signed ? String(data.get("author") || "").trim() : "";
    if (signed && !author) throw new Error("请填写署名，或选择匿名送出。");
    const body = data.get("message").trim();
    const photo = selectedPhoto();
    if (!body && !photo) throw new Error("请写下一句祝福，或添加一张照片。");
    if (!pending || pending.body !== body || pending.author !== author || pending.photo !== photo) {
      pending = { requestId: randomUuid(), visitorId, author, body, shareOk: false, photo };
    }
    if (photo) {
      const upload = new FormData();
      for (const field of ["requestId", "visitorId", "author", "body", "shareOk"]) {
        upload.append(field, pending[field]);
      }
      upload.append("photo", photo, "christmas.jpg");
      await api("trees/" + id + "/photo-message", { body: upload });
    } else {
      await api("trees/" + id + "/messages", { body: pending });
    }
    pending = undefined;
    $("#message-form").reset();
    syncSignature();
    updateCount();
    $("#message-form").hidden = true;
    $("#sent").hidden = false;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    $("a", dialog).focus();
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
  const labels = ["准备专属二维码…", "加载树和头像…", "绘制高清海报…", "打开成品…"];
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
  const button = $('[data-open="tree-inbox"]');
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
  async function refresh() {
    if (request) return request;
    if (Date.now() - fetched < 15000) return latest;
    request = load().then(page => {
      fetched = Date.now();
      latest = page;
      observe(page);
      return page;
    }).finally(() => { request = null; });
    return request;
  }
  function checkHome() {
    if (!document.hidden && !home.hidden) refresh().catch(() => {});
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

async function owner(id) {
  const fragment = params.has("owner") ? location.hash.slice(1) : "";
  const key = keyPattern.test(fragment) ? fragment : ownTrees()[id]?.key;
  if (!keyPattern.test(key)) {
    throw new Error("请使用创建时保存的私人管理链接打开这棵树。");
  }
  const load = before => api("trees/" + id + "/owner" + (before ? "?before=" + before : ""), { key });
  // A public link remains public. Only a verified local owner key opens the inbox.
  let tree;
  try {
    tree = await load();
  } catch (error) {
    if (params.has("t") && error.status === 403) return guest(id);
    throw error;
  }
  $(".postal-create-footer").hidden = true;
  if (remember(id, { key, name: tree.name, avatar: tree.avatar }) && location.hash) {
    history.replaceState(null, "", location.pathname + location.search);
  }
  const gestureOffer = `<a class="gesture-offer" href="../wish-tree/?v=letters1" target="_top" rel="noreferrer">
          <span>与朋友们的祝福手势交互<small>查看演示与兑换</small></span>
          <svg aria-hidden="true" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 19 19 5M6 5h13v13"/>
          </svg>
        </a>`;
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
        <p class="muted">海报自带二维码，好友一扫就能写祝福</p>
        <button type="button" class="button secondary" data-open="tree-inbox">查看祝福</button>
        ${gestureOffer}
      </div>
      <nav class="owner-links" aria-label="我的圣诞树">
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
        <h2>收到的祝福</h2>
        <button type="button" class="plain" id="close-book" hidden>合上书</button>
      </div>
      <div id="blessing-book"></div>
      ${gestureOffer}
      <dialog id="private-photo" class="gift-dialog" aria-label="仅你可见的照片">
        <img alt="朋友送来的照片" hidden>
        <p role="status"></p>
        <button id="close-photo" type="button" class="button">收起照片</button>
        <button id="delete-photo" type="button" class="plain" hidden>删除照片</button>
      </dialog>
    </section>
    <section class="wrap owner-page" id="tree-settings" data-view hidden>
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
  // Only carry the selection across this tab. Never put a private key in the URL.
  for (const offer of app.querySelectorAll(".gesture-offer")) {
    offer.addEventListener("click", () => {
      try { sessionStorage.setItem("branches.wish.postbox", id); } catch {}
    });
  }
  setText("#tree-heading", treeTitle(tree));
  showAvatar($("#tree-avatar"), tree.avatar, tree.name);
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
  if (takePlantingReceipt(id)) {
    spark?.();
    notice("你的圣诞树已种好");
  }
  const invite = activityLink("t", id);
  async function saveProfile(profile) {
    await api("trees/" + id + "/profile", { key, body: profile });
    Object.assign(tree, profile);
    notice("名字和头像已同步到留言页");
    remember(id, { key, ...profile });
    setText("#tree-heading", treeTitle(tree));
    document.title = treeTitle(tree) + " · 枝间";
    showAvatar($("#tree-avatar"), tree.avatar, tree.name);
  }
  const editor = $("#poster-content");
  const reload = $("#poster-reload");
  const meter = posterMeter(editor);
  let posterView;
  let loading = false;
  let attempts = 0;
  async function openPoster() {
    if (posterView || loading) return;
    loading = true;
    meter.start();
    reload.hidden = true;
    // Start the largest download alongside the two modules.
    const fullTree = new Image();
    fullTree.src = treeStyles.classic.full;
    let timer;
    try {
      const poster = new URL("./poster.js?v=9", import.meta.url);
      const qr = new URL("./vendor/qrcodegen.js", import.meta.url);
      if (attempts++) {
        for (const url of [poster, qr]) url.searchParams.set("retry", Date.now());
      }
      const [{ mountPoster }, { default: qrcodegen }] = await Promise.race([
        Promise.all([import(poster.href), import(qr.href)]),
        new Promise((_, reject) => { timer = setTimeout(reject, 10000); })
      ]);
      if (!editor.isConnected) return;
      posterView = mountPoster(editor, invite, tree, $("#poster-edit"), qrcodegen, saveProfile, meter);
    } catch {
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
      const path = "./book.js?v=7" + (bookAttempts++ ? "&retry=" + Date.now() : "");
      importing = import(path).then(({ mountBook }) => {
        showCover = mountBook(root, tree, load, attachPhoto, () => {
          history.pushState({ treeView: "poster-editor" }, "");
          showView("poster-editor");
        }, mailbox);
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
  function showView(id) {
    notice("");
    for (const panel of app.querySelectorAll("[data-view]")) panel.hidden = panel.id !== id;
    const heading = $("#" + id + " :is(h1,h2)");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    if (id === "poster-editor") openPoster();
    if (id === "tree-inbox") openBook();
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
  for (const button of app.querySelectorAll("[data-open]")) {
    button.addEventListener("click", () => {
      const id = button.dataset.open;
      history.pushState({ treeView: id }, "");
      showView(id);
    });
  }
  window.addEventListener("popstate", event => showView(event.state?.treeView || "tree-home"));
  if (history.state?.treeView) showView(history.state.treeView);
  setupOwnerLink(activityLink("owner", id, key));
  if (!navigator.connection?.saveData) {
    const warmBook = () => {
      prepareBook().catch(() => {});
      const artwork = new Image();
      artwork.fetchPriority = "low";
      artwork.src = "./assets/book-wreath.svg";
      // Only warm the public document, never the camera model or a private card.
      if (!/2g/.test(navigator.connection?.effectiveType || "")) {
        const hint = document.createElement("link");
        hint.rel = "prefetch";
        hint.href = "../wish-tree/?v=letters1";
        hint.fetchPriority = "low";
        document.head.append(hint);
      }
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

const metrics = [
  ["visits", "访问量"], ["users", "参与用户数"], ["trees", "圣诞树数"],
  ["messages", "留言数"], ["paid_users", "付费人数"], ["revenue_fen", "收入"], ["conversion", "转化率"]
];

function metricValue(row, field) {
  if (field === "revenue_fen") return "¥" + (row[field] / 100).toFixed(2);
  if (field === "conversion") return (row[field] * 100).toFixed(2) + "%";
  return row[field].toLocaleString("zh-CN");
}

function admin() {
  render(`
    <section class="wrap inner-heading">
      <p class="eyebrow">枝间 · 圣诞邮局</p><h1>活动后台</h1>
    </section>
    <section class="wrap surface admin-panel">
      <form id="login">
        <label for="admin-key">管理员密钥</label>
        <input id="admin-key" name="key" type="password" required autocomplete="off">
        <button class="button" type="submit">查看数据</button>
        <p class="form-status" role="status"></p>
      </form>
      <div id="dashboard" hidden>
        <div class="dashboard-title"><h2>活动概览</h2><button type="button" class="button" id="export">导出 CSV</button></div>
        <dl class="metrics"></dl>
        <p class="muted">按北京时间统计。访问量统计活动公开页面的打开次数。参与用户按创建、留言或付费的浏览器去重。转化率为付费人数 ÷ 参与用户数。</p>
        <p id="export-status" role="status"></p>
        <div class="table-scroll"><table>
          <caption>每日数据</caption><thead><tr><th scope="col">日期</th></tr></thead><tbody></tbody>
        </table></div>
      </div>
    </section>
  `, "活动后台");
  let adminKey;
  for (const [, label] of metrics) {
    const heading = document.createElement("th");
    heading.scope = "col";
    heading.textContent = label;
    $("thead tr").append(heading);
  }
  onSubmit("#login", async data => {
    const key = data.get("key").trim();
    if (!keyPattern.test(key)) throw new Error("管理密钥格式有误。");
    const { total, daily } = await api("admin/stats", { key });
    adminKey = key;
    $(".metrics").replaceChildren();
    for (const [field, label] of metrics) {
      const item = document.createElement("div");
      const term = document.createElement("dt");
      const value = document.createElement("dd");
      term.textContent = label;
      value.textContent = metricValue(total, field);
      item.append(term, value);
      $(".metrics").append(item);
    }
    $("tbody").replaceChildren();
    for (const row of daily) {
      const line = $("table").tBodies[0].insertRow();
      for (const value of [row.day, ...metrics.map(([field]) => metricValue(row, field))]) {
        line.insertCell().textContent = value;
      }
    }
    $("#login").reset();
    $("#login").hidden = true;
    $("#dashboard").hidden = false;
  });
  $("#export").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    setText("#export-status", "");
    try {
      const blob = await api("admin/stats.csv", { key: adminKey, csv: true });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "枝间圣诞邮局.csv";
      document.body.append(link);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      link.remove();
    } catch (error) { setText("#export-status", error.message); }
    finally { button.disabled = false; }
  });
}

async function start() {
  if (params.has("admin")) {
    $("postal-sky")?.remove();
    return admin();
  }
  if (!params.has("owner") && !params.has("t")) updateTreeLinks();
  for (const [mode, view] of [["owner", owner], ["t", guest], ["lights", lights]]) {
    if (!params.has(mode)) continue;
    const id = params.get(mode);
    if (!uuid.test(id)) throw new Error("这个链接好像不完整，请重新打开分享链接。");
    if (mode === "t" && keyPattern.test(ownTrees()[id]?.key)) return owner(id);
    return view(id);
  }
  location.replace(latestOwnerLink() || createTreeHref);
}

function refreshTreeLinks() {
  if (params.has("admin") || $("#tree-home")) return;
  if ($("#message-form") && keyPattern.test(ownTrees()[params.get("t")]?.key)) {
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

start().catch(error => {
  render(`<section class="wrap surface error"><h1>暂时打不开这页</h1>
    <p class="muted"></p><button type="button" class="button" id="retry">重试</button>
    <a class="plain" href="./">返回圣诞邮局</a></section>`);
  setText(".error p", error.message);
  $("#retry").addEventListener("click", () => location.reload());
});
