// Shared identity. The postal client remains the only writer of the login session.
function currentUser() {
  const user = read("branches.christmas.account", null);
  return /^[a-f0-9]{64}$/.test(user?.token) ? user : null;
}

function accountLink() {
  return `<button type="button" class="account-link" data-account onclick="openIdentity()">
    ${escapeHTML(currentUser()?.username || "注册 / 登录")} ↗</button>`;
}

async function mountAccount(host) {
  host.textContent = "正在打开账号…";
  try {
    const { openAccount } = await import("./christmas/account.js?v=3");
    if (host.isConnected) await openAccount(host, null, refreshIdentity);
  } catch (error) {
    host.textContent = error.message;
    const retry = document.createElement("button");
    retry.textContent = "重试";
    retry.className = "btn btn-secondary";
    retry.onclick = () => mountAccount(host);
    host.append(retry);
  }
}

function accountPage() {
  return `${navbar()}<main class="page"><div class="shell identity" id="identity"></div></main>`;
}

function openIdentity() {
  if (document.querySelector("#accountDialog")) return;
  const modal = document.createElement("dialog");
  modal.className = "identity";
  modal.id = "accountDialog";
  modal.setAttribute("aria-label","枝间账号");
  modal.innerHTML = `<button type="button" aria-label="关闭" class="close-identity">×</button><div></div>`;
  document.body.append(modal);
  modal.querySelector("button").onclick = () => modal.close();
  modal.onclose = () => modal.remove();
  modal.showModal();
  mountAccount(modal.querySelector("div"));
}

function refreshIdentity() {
  app.querySelectorAll("[data-account]").forEach(button => {
    button.textContent = (currentUser()?.username || "注册 / 登录") + " ↗";
  });
  if (state.view === "question-box-management" &&
      app.dataset.sessionUser !== (currentUser()?.username || "")) render();
  if (["home", "mine", "inbox"].includes(state.view)) refreshLibrary();
}

window.addEventListener("storage", e => {
  if (e.key === "branches.christmas.account" && e.oldValue !== e.newValue) {
    document.querySelector("#accountDialog")?.close();
    if (state.view === "account") render();
    else refreshIdentity();
  }
});
window.addEventListener("pageshow", e => { if (e.persisted) refreshIdentity(); });
document.addEventListener("visibilitychange", () => {
  // Coming back from copying an invitation must preserve an in-progress edit.
  if (state.view === "mine" && document.querySelector("#libraryList input")) return;
  if (!document.hidden && ["home", "mine", "inbox"].includes(state.view)) refreshLibrary();
});

function exploreTogether(event) {
  event.preventDefault();
  const need = event.currentTarget.querySelector("textarea").value.trim();
  if (/回音湖|反向匿名|我问大家|朋友匿名回答/.test(need)) return go("branch", "echo-lake");
  if (/收件|收到|未读|查看.*(信|问题)|来信/.test(need)) return go("inbox");
  if (/我的邀请|我的作品|我创建|我发起/.test(need)) return go("mine");
  if (/心愿|粒子|照片|手势|星光|贺卡|wish[ -]?tree/i.test(need)) return go("branch", WISH_TREE_BRANCH);
  if (/圣诞|邮局|祝福|写信|寄信|christmas/i.test(need)) return go("branch", CHRISTMAS_BRANCH);
  if (/提问|匿名|问答|问我|问问|留言|真心话|夸夸|问题|树洞|悄悄话|朋友.*问/.test(need)) {
    state.boxDraft = need.replace(/^(我想|我要|帮我)?(开|做|建|创建)?(一个|个)?匿名提问箱[。，！：: ]*/, "");
    go("branch", BOX_BRANCH);
    return;
  }
  go("branches");
  if (need) showToast("还没找到匹配的玩法，看看这些吧。");
}

function keepsake(kind) {
  const letter = kind === "letter";
  return `<svg class="keepsake" viewBox="0 0 80 80" aria-hidden="true">
    ${letter ? `<g transform="rotate(-9 40 40)">
      <path d="M37 25L46 4" stroke="#e8ba65" stroke-width="2"/>
      <path d="M5 23L73 20 76 65 7 67Z" fill="#d79351" stroke="#985731" stroke-width="2"/>
      <path d="M6 21L73 19 74 61 9 65Z" fill="#ffe9b4"/>
      <path d="M8 64L38 35 74 61Z" fill="#fff3d2" stroke="#c28c56"/>
      <path d="M5 22L41 50 73 19Z" fill="#fff7d9" stroke="#d6985e" stroke-width="2"/>
      <circle cx="41" cy="46" r="9" fill="#aa4332" stroke="#e57c3c" stroke-width="2"/>
      <path d="M37 49Q36 41 46 41Q46 49 37 49" fill="#f9c477"/>
    </g>` : `<path d="M40 0V18" stroke="#ffd994" stroke-width="2"/>
      <path d="M40 6L47 29 73 36 48 45 40 74 32 46 7 36 32 29Z" fill="#ffd574" stroke="#fff3c4" stroke-width="1.8"/>
      <path d="M40 6V37L7 36 32 29ZM40 37L73 36 48 45 40 74Z" fill="#dc862f"/>
      <path d="M40 17Q42 34 60 36Q42 39 40 60Q38 39 20 36Q38 34 40 17" fill="#fffce6"/>`}
    </svg>`;
}

function branchIllustration(slug) {
  if (slug === "echo-lake") return '<svg class="keepsake" viewBox="0 0 80 80" aria-hidden="true"><ellipse cx="40" cy="59" rx="36" ry="7" fill="none" stroke="#ffecc4"/><path fill="#ffde98" d="m4 35 37 15 35-18-13 24-43 2Z"/><path fill="#fff7e1" d="m22 42 17-25 20 24-18 9Z"/><path fill="#ebad69" d="M39 17 41 50 22 42Z"/><path fill="#fff9dd" d="M4 35 41 50 63 56 20 58Z"/></svg>';
  if (slug === CHRISTMAS_BRANCH) return '<img src="christmas/assets/tree-stardust-stamp.webp" alt="">';
  return keepsake(slug === BOX_BRANCH ? "letter" : "lantern");
}

const guestBoxesKey = "branches.guestBoxes";
function guestBoxes() {
  const saved = read(guestBoxesKey);
  return Array.isArray(saved) ? saved.filter(box => /^[a-z2-7]{8}$/.test(box?.id) &&
    /^[a-f0-9]{64}$/.test(box.ownerToken)) : [];
}

function manageHash(id, token) {
  return "#manage/" + id + (token ? "/" + token : "");
}

let libraryRevision = 0;
async function refreshLibrary() {
  const sequence = ++libraryRevision;
  if (state.view !== "home") {
    if (document.querySelector("#libraryList")) return refreshPersonalPage();
    return;
  }
  const root = document.querySelector("#homeReturn");
  if (!root) return;
  const user = currentUser();
  const guests = guestBoxes();
  const work = [];
  let client;
  if (Object.keys(read("branches.christmas.trees", {}) || {}).length) {
    try { client = await loadChristmasClient(); }
    catch (error) { work.push(Promise.reject(error)); }
  }
  if (user) work.push(questionBoxRequest("mine").then(data =>
    data.boxes.map(box => ({...box, kind: "letter", href: manageHash(box.id)}))));
  for (const box of guests) {
    work.push((async () => {
      const data = await questionBoxRequest("summary", {boxId: box.id, ownerToken: box.ownerToken});
      return [{ kind: "letter", title: box.title, id: box.id, guest: true, href: manageHash(box.id, box.ownerToken),
        pending: data?.pending || 0, latest: data?.latest }];
    })());
  }
  if (client) {
      for (const [id, tree] of client.savedTrees()) {
        work.push((async () => {
          const page = await client.api("trees/" + id + "/owner", {key: tree.key});
          const entries = read("branches.christmas.mail." + id, {})?.entries;
          const seen = new Map(Array.isArray(entries) ? entries : []);
          const unread = page?.messages.filter(msg => !seen.get(msg.id)) || [];
          return [{ kind: "lantern", title: (tree.name || "我") + "的圣诞树", guest: !tree.account, id,
            href: "./christmas/?owner=" + id + "&book=1",
            pending: unread.length, latest: unread[0]?.created_at, more: !!page?.nextBefore }];
        })());
      }
  }
  const result = await Promise.allSettled(work);
  if (!root.isConnected || sequence !== libraryRevision) return;
  if (currentUser()?.token !== user?.token) { refreshIdentity(); return; }
  const entries = result.flatMap(r => r.value || []);
  const rows = entries.filter((row,i) => entries.findIndex(other => other.id === row.id) === i);
  const active = rows.filter(row => row.pending);
  const total = active.reduce((n,row) => n + row.pending, 0);
  for (const pin of app.querySelectorAll(".tree-star")) {
    const isBox = pin.classList.contains("letter");
    const slug = isBox ? BOX_BRANCH : CHRISTMAS_BRANCH;
    const waiting = active.filter(item => pin.classList.contains(item.kind));
    pin.classList.toggle("waiting", !!waiting.length);
    pin.querySelector("small").textContent = waiting.length
      ? (isBox ? "查看待回答的问题 ↗" : "翻阅未读祝福 ↗")
      : getBranch(slug).summary;
    pin.onclick = () => {
      if (waiting.length === 1) location.href = waiting[0].href;
      else if (waiting.length > 1) go("inbox");
      else go("branch", slug);
    };
  }
  const questions = active.reduce((n,row) => row.kind === "letter" ? n + row.pending : n, 0);
  const caption = questions === total ? questions + " 个问题等你回答" :
    questions ? total + " 条消息等你查看" : total + " 封祝福等你拆开";
  root.innerHTML = total ? `<a href="#inbox">${caption} ↗</a>` :
    rows.length ? '<a href="#mine">回到我的邀请 ↗</a>' : "";
}
