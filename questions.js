// Public links never carry management credentials. Only an explicit backup
// includes the secret, in the fragment so it stays out of page requests.
const questions = (() => {
  const slug = "friends-anon-question-box";
  const storageKey = "branches.guestBoxes";
  const idPattern = /^[a-z2-7]{8}$/;
  const tokenPattern = /^[a-f0-9]{64}$/;
  const session = new Map();
  const visitors = new Map();

  function savedBoxes() {
    const stored = read(storageKey);
    const boxes = new Map(session);
    if (Array.isArray(stored)) for (const b of stored) {
      if (idPattern.test(b?.id) && tokenPattern.test(b.ownerToken) && !boxes.has(b.id)) boxes.set(b.id, b);
    }
    return [...boxes.values()];
  }

  function remember(box, ownerToken) {
    const entry = { id: box.id, title: box.title, ownerToken };
    session.set(box.id, entry);
    try {
      write(storageKey, [entry, ...savedBoxes().filter(b => b.id !== box.id)]);
      return true;
    } catch { return false; }
  }

  // A different random duplicate-submission key for each box, even when logged in.
  function visitor(id) {
    const key = "branches.visitor." + id;
    if (!visitors.has(id)) {
      let value;
      try { value = localStorage.getItem(key); } catch {}
      if (!/^[a-f0-9]{32}$/.test(value)) {
        value = crypto.randomUUID().replaceAll("-", "");
        try { localStorage.setItem(key, value); } catch {}
      }
      visitors.set(id, value);
    }
    return visitors.get(id);
  }

  async function request(operation, payload) {
    try { return await questionBoxRequest(operation, payload); }
    catch (error) {
      if (error instanceof TypeError || error.name === "TimeoutError") throw new Error("连接失败，请检查网络后重试。");
      throw error;
    }
  }

  async function busy(container, action) {
    if (container.hasAttribute("aria-busy")) return;
    container.setAttribute("aria-busy", "true");
    const controls = container.querySelectorAll("button,input,textarea");
    controls.forEach(c => c.disabled = true);
    try { await action(); }
    catch (error) { if (container.isConnected) showToast(error.message); }
    finally {
      controls.forEach(c => c.disabled = false);
      container.removeAttribute("aria-busy");
    }
  }

  function cover(label, title, note = "") {
    return `<header class="q-cover">
      <div><div class="q-caption">${label}</div><h1>${escapeHTML(title)}</h1>
      ${note ? `<p>${escapeHTML(note)}</p>` : ""}</div>
      <img src="assets/pond-letter.svg" alt="">
    </header>`;
  }

  function editor(name, label, placeholder, max, value = "") {
    return `<div class="q-field">
      <label><span>${label}</span>
        <textarea name="${name}" class="field inset-field" rows="3" maxlength="${max}"
          ${name === "greeting" ? "" : "required"} placeholder="${placeholder}">${escapeHTML(value)}</textarea>
      </label>
      <small class="q-count">${value.length} / ${max}</small></div>`;
  }

  function createView(root) {
    const boxes = savedBoxes();
    const saved = read(STORAGE.saved).includes(slug);
    root.innerHTML = `
      <div class="q-tools use-actions">
        <a href="#branches">← 返回发现</a>
        <a href="#mine">我的邀请 ↗</a>${accountLink()}
        <button class="btn-secondary" aria-pressed="${saved}" onclick="toggleSave(questions.slug)">${saved ? "已收藏 ✓" : "收藏"}</button>
      </div>
      ${boxes.length ? `<section class="q-paper q-library"><h2>我的提问箱 <small>此浏览器</small></h2>
        ${boxes.map(b => `<a href="#manage/${b.id}"><span>${escapeHTML(b.title)}</span><strong>查看收件箱 →</strong></a>`).join("")}
      </section>` : ""}
      <section class="q-paper q-create">
        ${cover("枝间 · 来信", "匿名提问箱", "把链接发给朋友，听听那些当面没问出口的话。")}
        <form class="q-pad">
          <h2>邀请朋友来提问</h2>
          <p class="q-hint">朋友无需登录。只有你选择公开回复后，其他人才能看到这条问答。</p>
          <label><span>提问箱名称</span><input class="field inset-field" name="title" maxlength="60" required placeholder="例如，小满的提问箱"></label>
          ${editor("greeting", "给朋友的话 <small>选填</small>", "如果只能问我一个问题，你想问什么？", 220, state.boxDraft.slice(0,220))}
          <button class="btn btn-primary">创建提问箱 →</button>
          <small>登录后可在「我的邀请」找回。游客请备份管理链接。</small>
        </form>
      </section>`;
    const form = root.querySelector("form");
    form.onsubmit = event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      if (!values.title.trim()) {
        showToast("请给提问箱起个名字。");
        return form.elements.title.focus();
      }
      busy(form, async () => {
        const box = await request("create", values);
        if (!idPattern.test(box.id) || (!box.linked && !tokenPattern.test(box.ownerToken))) throw new Error("未收到管理链接，请稍后重试。");
        state.boxDraft = "";
        const stored = box.linked || remember(box, box.ownerToken);
        if (!root.isConnected && stored) return;
        location.hash = "manage/" + box.id;
        showToast("已创建，复制提问链接发给朋友吧。");
      });
    };
  }

  function card(q) {
    return `<p class="q-text">${escapeHTML(q.content)}</p>
      ${q.answer ? `<p class="q-answer"><b>箱主回复</b>${escapeHTML(q.answer)}</p>` : ""}`;
  }

  function publicView(root, {box, questions}) {
    const owner = savedBoxes().some(b => b.id === box.id);
    root.innerHTML = `<section class="q-paper">
      ${cover("匿名提问箱", box.title, box.greeting)}
      <div class="q-pad">
        ${box.isOpen ? `<form>
          ${editor("content", "匿名提问", "写下你想问的事……", 500)}
          <p class="q-hint">不用登录，箱主看不到你的身份。若箱主公开回复，问题和回答都会展示在这里。请避免透露个人信息。</p>
          <button class="btn btn-primary">匿名发送 →</button>
        </form><div class="q-sent" role="status" hidden></div>`
        : '<p class="q-hint">箱主已暂停接收新问题，仍可浏览公开问答。</p>'}
      </div></section>
      <section class="q-paper q-pad"><h2>公开问答 <small>${questions.length === 100 ? "最近 100 条" : questions.length}</small></h2>
        ${questions.length ? questions.map(q => `<article>${card(q)}</article>`).join("") : '<p class="q-empty">还没有公开的回答。</p>'}
      </section>
      <a class="q-foot" href="${owner ? "#manage/" + box.id : "#branch/" + slug}">${owner ? "返回收件箱" : "我也想开一个提问箱"} →</a>`;
    const form = root.querySelector("form");
    if (!form) return;
    form.onsubmit = event => {
      event.preventDefault();
      const content = form.elements.content.value.trim();
      if (!content) return showToast("先写下你的问题吧。");
      busy(form, async () => {
        const result = await request("submit", { boxId: box.id, content, submitterId: visitor(box.id) });
        form.reset();
        form.hidden = true;
        const sent = root.querySelector(".q-sent");
        sent.hidden = false;
        sent.innerHTML = `<h2>${result.duplicate ? "这个问题已经送达过了" : "问题已匿名送达"}</h2>
          <p class="q-hint">保存这个页面，稍后回来看看箱主有没有公开回复。</p>
          <button class="btn">再问一个</button>`;
        const again = sent.querySelector("button");
        again.onclick = () => {
          sent.hidden = true;
          form.hidden = false;
          form.elements.content.dispatchEvent(new Event("input", { bubbles: true }));
          form.elements.content.focus();
        };
        again.focus();
      });
    };
  }

  function linkDialog(root, title, note, url, qr = false) {
    const dialog = document.createElement("dialog");
    dialog.className = "q-paper q-pad";
    dialog.setAttribute("aria-label", title);
    dialog.innerHTML = `<h2>${title}</h2><p class="q-hint">${note}</p>
      <input class="field inset-field" readonly aria-label="${title}">
      <div class="q-row"><button class="btn btn-primary">复制链接</button><button class="btn">关闭</button></div>`;
    root.append(dialog);
    dialog.onclose = () => dialog.remove();
    const field = dialog.querySelector("input");
    field.value = url;
    field.onclick = () => field.select();
    const [copy, close] = dialog.querySelectorAll("button");
    close.onclick = () => dialog.close();
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(url);
        copy.textContent = "已复制 ✓";
      } catch {
        field.select();
        dialog.querySelector("p").textContent = "请手动复制下方链接。" + note;
      }
    };
    dialog.showModal();
    if (qr) import("./christmas/vendor/qrcodegen.js").then(({default: qrgen}) => {
      const code = qrgen.QrCode.encodeText(url, qrgen.QrCode.Ecc.MEDIUM);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = (code.size + 8) * 8;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#163c36";
      for (let y = 0; y < code.size; y++) for (let x = 0; x < code.size; x++) {
        if (code.getModule(x, y)) ctx.fillRect((x+4)*8, (y+4)*8, 8, 8);
      }
      field.before(canvas);
    }).catch(() => dialog.querySelector("p").textContent = "二维码加载失败，请复制提问链接。");
  }

  function manageView(root, data, ownerToken) {
    const {box} = data;
    const auth = { boxId: box.id, ownerToken };
    const stored = !ownerToken || remember(box, ownerToken);
    const base = location.origin + location.pathname;
    const url = base + "#box/" + box.id;
    const backup = base + "#manage/" + box.id + "/" + ownerToken;
    if (stored && location.hash === "#manage/" + box.id + "/" + ownerToken) {
      history.replaceState(null, "", "#manage/" + box.id);
    }
    root.innerHTML = `<div class="q-tools"><a href="#branch/${slug}">← 我的提问箱</a>${ownerToken ? '<button id="backup">备份管理链接</button>' : '<a href="#mine">我的邀请 ↗</a>'}</div>
      <section class="q-paper">
        ${cover("我的收件箱", box.title)}
        <div class="q-pad">
          <div class="q-row"><button id="shareBox" class="btn btn-primary">复制提问链接</button>
            <button class="btn" id="showQr">二维码</button><a href="#box/${box.id}">查看提问页 ↗</a>
          </div>
          <p class="q-hint">${!ownerToken ? "已保存到账号的「我的邀请」。" : stored ? "已保存在本浏览器的「我的提问箱」。换设备前请备份管理链接。" : "本浏览器无法保存，请立即备份管理链接，否则离开后可能无法找回。"}</p>
          <div class="q-row q-status"><span></span><button class="btn"></button></div>
        </div>
      </section>
      <section class="q-paper q-pad">
        <div class="q-row q-filters"><button></button><button></button><button id="refreshBox">刷新</button></div>
        <div id="letters"></div>
      </section>`;
    const el = selector => root.querySelector(selector);
    if (ownerToken) el("#backup").onclick = () => linkDialog(root, "私人管理链接", "仅供自己保存，持有此链接的人可以查看、回复和移除问题。请勿发给朋友。", backup);
    if (!stored) el("#backup").click();
    if (ownerToken) {
      const tools = el(".q-tools");
      if (!currentUser()) tools.insertAdjacentHTML("beforeend",accountLink());
      else {
        const link = document.createElement("button");
        link.textContent = "存入我的邀请";
        link.onclick = async () => {
          if (!confirm(`将提问箱存入「${currentUser().username}」？绑定后无法改绑，原私人管理链接仍然有效。`)) return;
          link.disabled = true;
          try {
            await request("bind", auth);
            session.delete(box.id);
            write(storageKey, savedBoxes().filter(b => b.id !== box.id));
            if (root.isConnected) {
              state.ownerToken = null;
              history.replaceState(null, "", "#manage/" + box.id);
              render();
            }
          } catch (error) { showToast(error.message); link.disabled = false; }
        };
        tools.append(link);
      }
    }
    el("#shareBox").onclick = async () => {
      try { await navigator.clipboard.writeText(url); showToast("提问链接已复制，可以发给朋友了。"); }
      catch { linkDialog(root, "提问链接", "请复制下方链接发给朋友。", url); }
    };
    el("#showQr").onclick = () => linkDialog(root, "提问二维码", "朋友扫码即可匿名提问。", url, true);
    function status() {
      el(".q-status span").textContent = box.isOpen ? "正在接收匿名提问" : "已暂停接收，公开问答仍可见";
      el(".q-status button").textContent = box.isOpen ? "暂停接收" : "恢复接收";
    }
    status();
    el(".q-status button").onclick = () => busy(root, async () => {
      const result = await request("setOpen", { ...auth, isOpen: !box.isOpen });
      box.isOpen = result.isOpen;
      status();
    });

    const [pending, answered, refresh] = root.querySelectorAll(".q-filters button");
    const drafts = new Map();
    const target = state.letterTarget;
    state.letterTarget = null;
    const match = target?.boxId === box.id && data.questions.find(q=>q.id === target.id);
    let published = match ? match.status === "answered" : false;
    function list() {
      const rows = data.questions.filter(q => (q.status === "answered") === published);
      const count = data.questions.filter(q => q.status === "answered").length;
      pending.textContent = "待回复 " + (data.questions.length - count);
      answered.textContent = "已公开 " + count;
      pending.setAttribute("aria-pressed", !published);
      answered.setAttribute("aria-pressed", published);
      const letters = el("#letters");
      letters.innerHTML = rows.length ? "" : `<p class="q-empty">${published ? "公开回复后，问答会出现在这里。" : "暂无待回复的问题。把提问链接发给朋友吧。"}</p>`;
      for (const q of rows) {
        const item = document.createElement("article");
        item.innerHTML = card(q) + `<div class="q-row">
          <button class="btn">${published ? "编辑回复" : "写回复"}</button><button class="q-remove">移除</button></div>`;
        letters.append(item);
        if (q === match) item.id = "opened-question";
        const [edit, remove] = item.querySelectorAll("button");
        remove.onclick = () => {
          if (!confirm("确定移除这条问题及回复吗？移除后无法恢复。")) return;
          busy(root, async () => {
            await request("remove", {...auth, questionId: q.id});
            data.questions = data.questions.filter(row => row.id !== q.id);
            drafts.delete(q.id);
            list();
            showToast("已移除");
          });
        };
        function startReply(focus) {
          const actions = item.querySelector(".q-row");
          actions.hidden = true;
          const form = document.createElement("form");
          form.innerHTML = editor("answer", "你的回复", "写下你的回答……", 1000, drafts.get(q.id) ?? q.answer ?? "") +
            `<p class="q-hint">发布后，所有打开提问链接的人都能看到这条问题和回答。</p>
            <div class="q-row"><button class="btn btn-primary">${published ? "更新公开回复" : "公开回复"}</button>
            <button type="button" class="btn">取消</button></div>`;
          item.append(form);
          const answer = form.elements.answer;
          answer.oninput = () => drafts.set(q.id, answer.value);
          form.querySelector('[type="button"]').onclick = () => {
            drafts.delete(q.id);
            form.remove();
            actions.hidden = false;
            edit.focus();
          };
          form.onsubmit = event => {
            event.preventDefault();
            const value = answer.value.trim();
            if (!value) return showToast("先写下你的回复吧。");
            busy(root, async () => {
              await request("answer", {...auth, questionId: q.id, answer: value});
              q.answer = value.replace(/\s+/g, " ");
              q.status = "answered";
              drafts.delete(q.id);
              list();
              showToast("回复已发布，可在「已公开」查看。");
            });
          };
          if (focus) answer.focus();
        }
        edit.onclick = () => startReply(true);
        if (drafts.has(q.id)) startReply(false);
      }
    }
    pending.onclick = () => { published = false; list(); };
    answered.onclick = () => { published = true; list(); };
    refresh.onclick = () => busy(root, async () => {
      const latest = await request("adminList", auth);
      data.questions = latest.questions;
      box.isOpen = latest.box.isOpen;
      status();
      list();
      showToast("收件箱已刷新");
    });
    list();
    if (match) requestAnimationFrame(() => {
      if (!root.isConnected) return;
      const article = el("#opened-question");
      if (!article) return;
      if (!published) article.querySelector("button").click();
      article.scrollIntoView({block:"center"});
    });
  }

  async function mount(create) {
    app.innerHTML = navbar() + '<main class="q-page"></main>';
    const root = app.querySelector(".q-page");
    root.addEventListener("input", event => {
      const t = event.target;
      if (t.tagName === "TEXTAREA") t.closest(".q-field").querySelector("small.q-count").textContent = t.value.length + " / " + t.maxLength;
    });
    if (create) return createView(root);
    const boxId = state.boxId;
    app.dataset.sessionUser = currentUser()?.username || "";
    const admin = state.view === "question-box-management";
    const ownerToken = admin && (state.ownerToken || savedBoxes().find(b => b.id === boxId)?.ownerToken);
    root.innerHTML = '<p role="status">正在打开提问箱……</p>';
    try {
      if (!idPattern.test(boxId)) throw new Error("提问箱地址不完整，请检查链接。");
      if (admin && !tokenPattern.test(ownerToken) && !currentUser()) {
        root.innerHTML = `<section class="q-paper q-pad"><h1>请登录查看来信</h1>
          <p>游客请打开之前备份的完整管理链接。</p>${accountLink()}</section>`;
        return;
      }
      const data = await request(admin ? "adminList" : "get", admin ? { boxId, ownerToken } : { boxId });
      if (!root.isConnected) return;
      if (admin) manageView(root, data, ownerToken);
      else publicView(root, data);
    } catch (error) {
      root.innerHTML = `<section class="q-paper q-pad"><h1>无法打开提问箱</h1>
        <p role="alert">${escapeHTML(error.message)}</p><div class="q-row">
        <button class="btn" onclick="render()">重试</button><a href="#branch/${slug}">我的提问箱 →</a></div></section>`;
    }
  }

  return { slug, mount };
})();
