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
      app.dataset.sessionUser !== (currentUser()?.username || "")) loadQuestionBoxManagement();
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
  if (slug === CHRISTMAS_BRANCH) return '<img src="christmas/assets/tree-stardust-stamp.webp" alt="">';
  return keepsake(slug === BOX_BRANCH ? "letter" : "lantern");
}

function letterDesk() {
  const draft = state.boxDraft.slice(0,220);
  state.boxDraft = "";
  return `${navbar()}<main class="page"><div class="shell letter-desk">
    <div class="letter-intro">
      <a href="#branches">← 发现</a>
      <h1>匿名提问箱</h1>
      <p>发给朋友，收下那些当面没问出口的话。</p>
      <a href="#mine">查看我的提问箱 ↗</a>
    </div>
    <form id="branchForm" class="stationery" onsubmit="createQuestionBox(event)">
      <div class="letter-heading"><span>致朋友</span>${keepsake("letter")}</div>
      <label for="boxTitle">提问箱名字</label>
      <input id="boxTitle" name="title" required maxlength="60" placeholder="例如，小满的提问箱">
      <label for="boxNote">邀请语 <small>选填</small></label>
      <textarea id="boxNote" name="greeting" maxlength="220" rows="3" placeholder="如果只能问我一个问题，你想问什么？">${escapeHTML(draft)}</textarea>
      <button class="btn btn-primary" type="submit">创建提问箱 →</button>
      <div class="box-auth">${accountLink()}<small>登录后可跨设备找回，游客请保管私人链接。</small></div>
    </form>
  </div></main>`;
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

function rememberGuestBox(id, ownerToken, title) {
  if (!ownerToken) return;
  const boxes = guestBoxes();
  if (boxes.some(b => b.id === id && b.title === title && b.ownerToken === ownerToken)) return;
  try {
    write(guestBoxesKey, [{ id, ownerToken, title }, ...boxes.filter(b => b.id !== id)]);
  } catch { showToast("本机无法保存，请复制私人管理链接。"); }
}

async function bindMyBox(button) {
  const {boxId, ownerToken} = state;
  const user = currentUser();
  if (!user || !ownerToken) return;
  if (!confirm(`将提问箱存入「${user.username}」？绑定后无法改绑，原私人链接仍然有效。`)) return;
  button.disabled = true;
  try {
    await questionBoxRequest("bind", {boxId, ownerToken});
    write(guestBoxesKey, guestBoxes().filter(b => b.id !== boxId));
    if (button.isConnected) location.replace(manageHash(boxId));
  } catch (error) { showToast(error.message); button.disabled = false; }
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

// Render only the published answer, never the private draft or management link.
function saveAnswerCard(button) {
  const card = button.closest("article");
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  const ctx = canvas.getContext("2d");
  function wrap(text, font) {
    ctx.font = font;
    const lines = [];
    let line = "";
    for (const c of text) {
      if (ctx.measureText(line + c).width > 870) {lines.push(line);line = "";}
      line += c;
    }
    return [...lines,line];
  }
  const question = wrap(card.querySelector("p").textContent, "bold 44px serif");
  const answer = wrap(card.querySelector(".question-answer").textContent, "38px serif");
  const height = canvas.height = Math.max(1080, 450 + question.length*66 + answer.length*60);
  const wash = ctx.createLinearGradient(0,0,1080,height);
  wash.addColorStop(0,"#f8e8cd"); wash.addColorStop(1,"#b1cfc4");
  ctx.fillStyle = wash; ctx.fillRect(0,0,1080,height);
  ctx.fillStyle = "#fffaf0"; ctx.fillRect(56,56,968,height-112);
  ctx.fillStyle = "#375749"; ctx.font = "32px serif";ctx.fillText("枝 间    /    匿 名 提 问 箱",105,155);
  let y = 270;
  ctx.font = "bold 44px serif";
  for (const line of question) {ctx.fillText(line,105,y);y+=66;}
  ctx.fillStyle = "#bb6546";ctx.fillRect(105,y,74,4);y+=80;
  ctx.fillStyle = "#27453e";ctx.font = "38px serif";
  for (const line of answer) {ctx.fillText(line,105,y);y+=60;}
  ctx.font = "27px serif";ctx.fillText("万象生于一枝。",105,height-115);
  const a = document.createElement("a");
  a.href = canvas.toDataURL(); a.download = "枝间·回答卡.png"; a.click();
}

function saveLocalBox() {
  rememberGuestBox(state.boxId, state.ownerToken, app.querySelector(".question-box-title").textContent);
  loadQuestionBoxManagement();
}
