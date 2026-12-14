const $ = (selector, root = document) => root.querySelector(selector);
const app = $("#app");
const local = ["localhost", "127.0.0.1"].includes(location.hostname);
const apiBase = local
  ? "http://127.0.0.1:8787/christmas-api/"
  : "https://branches-api.dearjenniflora.com/christmas-api/";
const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;
const keyPattern = /^[\da-f]{64}$/;
const dateLabel = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit"
});
const params = new URLSearchParams(location.search);
const storage = "branches.christmas.";
const sample = [
  { author: "未晚", body: "希望你今年积攒的勇气，明年都能用在喜欢的事上。" },
  { author: "Jamie", body: "谢谢你听我说了这么多心事。下次见面，还是去那家咖啡店吧。" },
  { author: "匿名的朋友", body: "冷的时候记得戴围巾。圣诞快乐，天天快乐。" },
  { author: "小竹", body: "好久不见，等第一场雪的时候一起吃火锅。" }
];

function saved(key) {
  try { return localStorage.getItem(storage + key); } catch { return null; }
}

function keep(key, value) {
  try {
    localStorage.setItem(storage + key, value);
    return true;
  } catch { return false; }
}

function ownTrees() {
  try { return JSON.parse(saved("trees")) || {}; } catch { return {}; }
}

function remember(id, data) {
  const trees = ownTrees();
  trees[id] = { ...trees[id], ...data };
  return keep("trees", JSON.stringify(trees));
}

let visitorId = saved("visitor");
if (!uuid.test(visitorId)) {
  visitorId = crypto.randomUUID();
  keep("visitor", visitorId);
}

function secret() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte =>
    byte.toString(16).padStart(2, "0")).join("");
}

function activityLink(mode, id, key) {
  const url = new URL("./", location.href);
  url.searchParams.set(mode, id);
  if (key) url.hash = key;
  return url;
}

async function api(path, { body, key, csv } = {}) {
  let response;
  try {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    if (key) headers.Authorization = "Bearer " + key;
    response = await fetch(apiBase + path, {
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
      credentials: "omit",
      signal: AbortSignal.timeout(12000)
    });
  } catch {
    throw new Error("暂时连不上圣诞邮局，请检查网络后重试。");
  }
  if (response.status === 204) return;
  if (csv && response.ok) return response.blob();
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || "邮局暂时忙，请稍后再试。");
  return result;
}

function countVisit() {
  api("visits", { body: {} }).catch(() => {});
}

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
    status.textContent = "";
    button.disabled = true;
    try {
      await action(new FormData(form));
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}

function artwork(container, lights = []) {
  const art = $("#tree-art").content.firstElementChild.cloneNode(true);
  const ornaments = $(".ornaments", art);
  const spots = [[47, 27], [57, 38], [38, 41], [46, 49], [61, 52], [30, 57], [52, 62],
    [71, 68], [40, 69], [22, 73], [61, 76], [48, 81], [76, 80], [34, 81], [54, 72]];
  spots.forEach(([left, top], index) => {
    const message = lights[index];
    const light = document.createElement(message ? "button" : "i");
    light.className = "ornament";
    light.style.left = left + "%";
    light.style.top = top + "%";
    if (message) {
      light.type = "button";
      light.setAttribute("aria-label", "阅读 " + message.author + " 的留言");
      light.addEventListener("click", () => {
        const card = $("#featured-message");
        $(".message-content", card).textContent = message.body;
        $(".message-author", card).textContent = "—— " + message.author;
        card.hidden = false;
        card.focus();
      });
    }
    ornaments.append(light);
  });
  if (lights.length) art.removeAttribute("aria-hidden");
  container.replaceChildren(art);
}

function home() {
  render(`
    <section class="hero wrap">
      <div class="hero-copy">
        <p class="eyebrow">枝间 · 圣诞邮局</p>
        <h1>把祝福，<br>挂在枝上<span>。</span></h1>
        <p class="intro">种一棵自己的圣诞树，把邀请发给好友。<br>今年收到的每一句祝福，都可以免费读到。</p>
        <a class="button" href="#plant">种下我的圣诞树 <span aria-hidden="true">↘</span></a>
      </div>
      <div class="art-slot"></div>
    </section>
    <section id="plant" class="wrap surface form-surface">
      <div>
        <p class="eyebrow">种一棵树</p>
        <h2>给你的树起个名字。</h2>
        <p class="muted">朋友打开邀请链接，就能给你留下一句圣诞祝福。</p>
      </div>
      <form id="plant-form">
        <label for="tree-name">树的名字</label>
        <input id="tree-name" name="name" required maxlength="30" placeholder="例如：小枝的圣诞树">
        <label for="greeting">给朋友的邀请语 <span class="optional">选填</span></label>
        <textarea id="greeting" name="greeting" maxlength="140" rows="3" placeholder="今年想收到你的一句祝福。"></textarea>
        <button type="submit" class="button">生成我的分享链接 <span aria-hidden="true">↗</span></button>
        <p class="form-status" role="status"></p>
      </form>
    </section>
    <section class="wrap surface saved-trees" id="saved" hidden>
      <h2>我的圣诞树</h2><ul></ul>
    </section>
  `);
  artwork($(".art-slot"));
  countVisit();
  const trees = Object.entries(ownTrees()).filter(([id, data]) => uuid.test(id) && keyPattern.test(data?.key));
  if (trees.length) {
    $("#saved").hidden = false;
    for (const [id, data] of trees.reverse()) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = activityLink("owner", id);
      link.textContent = data.name || "打开我的圣诞树";
      item.append(link);
      $("#saved ul").append(item);
    }
  }

  let pending;
  try { pending = JSON.parse(sessionStorage.getItem(storage + "pending-tree")); } catch {}
  onSubmit("#plant-form", async data => {
    const name = data.get("name").trim();
    const greeting = data.get("greeting").trim();
    if (!name) throw new Error("请给你的树写一个名字。");
    if (!pending || pending.name !== name || pending.greeting !== greeting) {
      pending = { id: crypto.randomUUID(), ownerKey: secret(), name, greeting, visitorId };
    }
    try { sessionStorage.setItem(storage + "pending-tree", JSON.stringify(pending)); } catch {}
    const { id, ownerKey } = pending;
    await api("trees", { body: pending });
    remember(id, { name, key: ownerKey });
    try { sessionStorage.removeItem(storage + "pending-tree"); } catch {}
    location.assign(activityLink("owner", id, ownerKey));
  });
}

async function guest(id) {
  const tree = await api("trees/" + id);
  render(`
    <section class="wrap hero guest">
      <div class="hero-copy">
        <p class="eyebrow">一份圣诞邀请</p>
        <h1 id="tree-heading"></h1>
        <p id="greeting-note" class="intro"></p>
        <a href="#write" class="button">写一句祝福 <span aria-hidden="true">↘</span></a>
      </div>
      <div class="art-slot"></div>
    </section>
    <section class="wrap surface form-surface" id="write">
      <div><p class="eyebrow">给这棵树</p><h2>挂上一张祝福卡。</h2><p class="muted">留言默认只有树主人可以阅读。</p></div>
      <form id="message-form">
        <label for="author">署名 <span class="optional">选填</span></label>
        <input id="author" name="author" maxlength="24" placeholder="匿名的朋友">
        <label for="message">你的圣诞祝福</label>
        <textarea id="message" name="message" rows="5" maxlength="360" required placeholder="想对树主人说什么？"></textarea>
        <label class="check"><input type="checkbox" name="share"><span>如果树主人公开分享灯树，我愿意显示这条留言和署名。</span></label>
        <button type="submit" class="button">挂上我的祝福 <span aria-hidden="true">✦</span></button>
        <p class="form-status" role="status"></p>
      </form>
      <div id="sent" hidden>
        <h3 tabindex="-1">祝福已经挂上树了。</h3>
        <a href="./#plant">我也想种一棵树 ↗</a>
        <button type="button" class="plain" id="again">再写一张</button>
      </div>
    </section>
  `, tree.name);
  setText("#tree-heading", tree.name);
  setText("#greeting-note", tree.greeting || "这个冬天，想收藏你的一句祝福。");
  artwork($(".art-slot"));
  countVisit();
  let pending;
  onSubmit("#message-form", async data => {
    const author = data.get("author").trim();
    const body = data.get("message").trim();
    const shareOk = data.has("share");
    if (!body) throw new Error("请写下一句祝福。");
    if (!pending || pending.body !== body || pending.author !== author || pending.shareOk !== shareOk) {
      pending = { requestId: crypto.randomUUID(), visitorId, author, body, shareOk };
    }
    await api("trees/" + id + "/messages", { body: pending });
    pending = undefined;
    $("#message-form").reset();
    $("#message-form").hidden = true;
    $("#sent").hidden = false;
    $("#sent h3").focus();
  });
  $("#again").addEventListener("click", () => {
    $("#sent").hidden = true;
    $("#message-form").hidden = false;
    $("#author").focus();
  });
}

function copyLink(buttonSelector, inputSelector, link) {
  const input = $(inputSelector);
  input.value = link.href;
  $(buttonSelector).addEventListener("click", async () => {
    const status = $(".copy-status", input.parentElement.parentElement);
    try {
      await navigator.clipboard.writeText(link.href);
      status.textContent = "链接已复制。";
    } catch {
      input.type = "text";
      input.focus();
      input.select();
      status.textContent = "链接已选中，请手动复制。";
    }
  });
}

function appendMessages(list, messages) {
  for (const message of messages) {
    const item = document.createElement("li");
    item.className = "letter";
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
    status.textContent = "";
    try {
      page = await load(page.nextBefore);
      display(page.messages);
      button.hidden = !page.nextBefore;
      status.textContent = page.nextBefore ? "已载入更多留言。" : "已看到全部留言。";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}

async function owner(id) {
  const fragment = location.hash.slice(1);
  const key = keyPattern.test(fragment) ? fragment : ownTrees()[id]?.key;
  if (!keyPattern.test(key)) {
    throw new Error("请使用创建时保存的私人管理链接打开这棵树。");
  }
  const load = before => api("trees/" + id + "/owner" + (before ? "?before=" + before : ""), { key });
  const tree = await load();
  if (remember(id, { key, name: tree.name }) && location.hash) {
    history.replaceState(null, "", location.pathname + location.search);
  }
  render(`
    <section class="wrap inner-heading">
      <p class="eyebrow">我的圣诞树</p><h1 id="tree-heading"></h1>
      <p class="intro">朋友的祝福会出现在下面，你可以随时回来免费读完。</p>
    </section>
    <div class="wrap link-grid">
      <section class="surface link-panel">
        <h2>邀请朋友留言</h2>
        <label for="invite-link">把这条链接发给朋友</label>
        <div class="copy-row"><input id="invite-link" type="url" readonly><button type="button" class="button" id="invite-copy">复制</button></div>
        <p class="copy-status" role="status"></p>
      </section>
      <section class="surface link-panel">
        <h2>保存私人管理链接</h2>
        <label for="owner-link">换设备时用这条链接回来，请自行保存</label>
        <div class="copy-row"><input id="owner-link" type="password" readonly autocomplete="off"><button type="button" class="button" id="owner-copy">复制</button></div>
        <p class="copy-status" role="status"></p>
      </section>
    </div>
    <section class="wrap inbox">
      <h2>收到的留言</h2>
      <p class="muted" id="empty" hidden>还没有留言。把邀请链接发给朋友吧。</p>
      <ul class="letters" id="letters"></ul>
      <button type="button" class="plain" id="more" hidden>加载更多留言</button>
      <p id="page-status" role="status"></p>
    </section>
    <section class="wrap surface premium">
      <div><p class="eyebrow">灯树纪念页</p><h2>把留言点成灯。</h2></div>
      <div class="premium-info">
        <p class="muted" id="premium-status"></p>
        <a class="plain" href="?preview=1">看看灯树示例 ↗</a>
        <div id="publish-tools" hidden>
          <p class="muted">公开页面仅展示已同意分享的留言。</p>
          <button type="button" class="button" id="publish"></button>
          <a id="lights-link" hidden>打开公开灯树 ↗</a>
          <p id="publish-status" role="status"></p>
        </div>
      </div>
    </section>
  `, tree.name);
  setText("#tree-heading", tree.name);
  copyLink("#invite-copy", "#invite-link", activityLink("t", id));
  copyLink("#owner-copy", "#owner-link", activityLink("owner", id, key));
  $("#empty").hidden = tree.messages.length > 0;
  paginate(tree, load, messages => appendMessages($("#letters"), messages));
  setText("#premium-status", tree.paid ? "灯树已经解锁。" : "¥4.90 · 付费解锁即将开放");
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
  const page = id ? await load() : { messages: sample };
  render(`
    <section class="wrap hero guest lights-hero">
      <div class="hero-copy">
        <p class="eyebrow" id="lights-label"></p>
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
  `, page.name || "灯树示例");
  setText("#lights-label", id ? "灯树纪念页" : "灯树示例");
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
  if (params.has("admin")) return admin();
  if (params.has("preview")) return lights();
  for (const [mode, view] of [["owner", owner], ["t", guest], ["lights", lights]]) {
    if (!params.has(mode)) continue;
    const id = params.get(mode);
    if (!uuid.test(id)) throw new Error("这个链接好像不完整，请重新打开分享链接。");
    return view(id);
  }
  home();
}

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
