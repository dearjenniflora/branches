import { progress, resumeProgress, api, activityLink, postalAccount, saveAccount, savedTrees } from "./client.js?v=16";
import { createTreeHref } from "./profile.js?v=5";

async function passwordProof(username, password) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  // Each normalized account name is unique and immutable within the postal service.
  const proof = await crypto.subtle.deriveBits({
    name: "PBKDF2", hash: "SHA-256", iterations: 600000,
    salt: encoder.encode("branches.dearjenniflora.com/postal/v1/" + username)
  }, key, 256);
  return Array.from(new Uint8Array(proof), n => n.toString(16).padStart(2, "0")).join("");
}

export async function openAccount(app, currentId, onChange, onSignedIn) {
  if (!onChange) document.title = "我的账号 · 枝间";
  app.innerHTML = `<section class="wrap surface postal-panel">
    <p class="eyebrow">✦　BRANCHES　✦</p><h1>枝间账号</h1>
    <div id="postal-member"></div><p role="status" class="form-status"></p>
  </section>`;
  const box = app.querySelector("#postal-member");
  const status = app.querySelector(".form-status");
  const session = postalAccount();
  if (session) {
    status.textContent = "正在取回你的邀请…";
    try {
      const user = await api("account", { key: session.token });
      if (postalAccount()?.token !== session.token) return location.reload();
      return showAccount(user);
    } catch (error) {
      if (error.status !== 401) throw error;
      status.textContent = error.message;
    }
  }
  box.innerHTML = `<p class="muted">枝间、提问箱和圣诞邮局共用一个账号。<br>游客也可以匿名提问、给朋友写信。</p>
    <form id="postal-auth">
      <label for="postal-user">账号</label>
      <input id="postal-user" name="username" required autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="254" autocorrect="off">
      <label for="postal-password">密码</label>
      <input id="postal-password" name="password" type="password" required minlength="10" maxlength="128" placeholder="至少 10 位，请单独设置">
      <p class="muted" id="postal-password-hint">邮箱仅用于登录，无需验证。请记好密码，暂不支持找回。</p>
      <button type="submit" class="button"></button>
      <button type="button" class="plain" id="postal-switch"></button>
    </form>`;
  const form = box.querySelector("form");
  const submit = form.querySelector("[type=submit]");
  const toggle = form.querySelector("#postal-switch");
  const login = form.elements.username;
  const pass = form.querySelector("#postal-password");
  const pending = currentId && new URLSearchParams(location.search).get("after") === "share"
    ? savedTrees().find(([id, tree]) => id === currentId && !tree.account)?.[1] : null;
  const joining = pending && resumeProgress("join",currentId,3);
  const note = document.createElement("p");
  note.id = "binding-note";
  note.textContent = pending ? "注册后将「" + pending.name + "」的圣诞树存入新账号，绑定后无法改绑。" : "";
  submit.before(note);
  let register = Boolean(currentId);
  function setMode() {
    note.hidden = !register || !pending;
    submit.textContent = register ? (pending ? "注册并保存这棵树" : "注册枝间账号") : "登录枝间";
    toggle.textContent = register ? "已有账号？登录" : "还没有账号？注册";
    form.querySelector('label[for="postal-user"]').textContent = register ? "邮箱" : "邮箱或原账号";
    login.type = register ? "email" : "text";
    login.inputMode = register ? "email" : "text";
    login.placeholder = register ? "请输入你的邮箱" : "请输入邮箱或原账号";
    pass.autocomplete = register ? "new-password" : "current-password";
    form.querySelector("#postal-password-hint").hidden = !register;
  }
  setMode();
  toggle.onclick = () => { register = !register; status.textContent = ""; setMode(); };
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const username = login.value.trim().toLowerCase();
    if (!username || (register && !username.includes("@"))) {
      status.textContent = "请输入完整的邮箱地址。";
      return;
    }
    submit.disabled = toggle.disabled = true;
    status.textContent = register ? "正在注册…" : "正在登录…";
    try {
      if (joining && register) progress("join",4);
      const proof = await passwordProof(username, pass.value);
      const user = await api(register ? "account/register" : "account/login", { body: { username, proof } });
      form.reset();
      if (register && pending) {
        if (joining) progress("join",5);
        // Keep the new login even if the separate tree binding must be retried.
        saveAccount(user);
        status.textContent = "账号已注册，正在保存圣诞树…";
        try {
          const linked = await api("account/bind", {
            key: user.token, body: { id: currentId, ownerKey: pending.key }
          });
          if (postalAccount()?.token !== user.token) return location.reload();
          if (joining) progress("join",6);
          showAccount({ ...linked, friendNumber: user.friendNumber });
        } catch (error) {
          if (postalAccount()?.token !== user.token) return location.reload();
          if (joining) progress("join",5,"bindError");
          showAccount(user);
          status.textContent = "账号已注册，尚未确认树已存入账号。" + error.message;
        }
      } else showAccount(user);
    } catch (error) {
      if (joining && register) progress("join",4,"error");
      status.textContent = error.message;
    }
    finally { submit.disabled = toggle.disabled = false; }
  };

  function showAccount(user) {
    saveAccount(user);
    onSignedIn?.();
    if (!onChange) {
      const params = new URLSearchParams(location.search);
      const resume = params.get("resume");
      if (resume && user.trees.some(item => item.id === resume)) {
        const link = activityLink("owner", resume);
        if (params.has("book")) link.searchParams.set("book", "1");
        return location.replace(link);
      }
    }
    onChange?.();
    status.textContent = "";
    box.innerHTML = `<p class="member-name"></p><div class="postal-saved"></div>
      <button type="button" class="plain" id="postal-logout">退出登录</button>`;
    box.querySelector(".member-name").textContent = "已登录 · " + (user.username.startsWith("朋友·") ? "邮箱账号" : user.username);
    const list = box.querySelector(".postal-saved");
    const entries = savedTrees().sort(([a], [b]) => Number(b === currentId) - Number(a === currentId));
    if (onChange) {
      list.innerHTML = '<a class="button" href="#mine" onclick="this.closest(\'dialog\')?.close()">我的邀请 ↗</a>';
    } else {
      box.querySelector(".member-name").insertAdjacentHTML("afterend", '<a class="plain" href="../#mine">我的邀请 ↗</a>');
    }
    if (!entries.length && !onChange) {
      list.innerHTML = `<p class="muted">每人一棵圣诞树，新建的树会自动存入账号。</p>
        <a class="button" href="${createTreeHref}">去创建我的圣诞树</a>`;
    }
    for (const [id, tree] of entries) {
      const link = document.createElement("a");
      link.className = tree.account ? "button" : "plain";
      link.href = activityLink("owner", id);
      link.textContent = (tree.name || "我") + "的圣诞树 ↗";
      list.append(link);
      if (tree.account) continue;
      const hint = document.createElement("span");
      hint.className = "muted";
      if (user.trees.length) {
        hint.textContent = "这棵树仍保留在本机。当前账号已有圣诞树，不能再绑定另一棵。";
        list.append(hint);
        continue;
      }
      hint.textContent = "这棵树仅保存在本机。存入后无法改绑，请确认账号。";
      const bind = document.createElement("button");
      bind.className = "button";
      bind.textContent = "将这棵树存入账号";
      bind.onclick = async () => {
        bind.disabled = true;
        try {
          const updated = await api("account/bind", { key: user.token, body: { id, ownerKey: tree.key } });
          if (postalAccount()?.token !== user.token) return location.reload();
          showAccount(updated);
          status.textContent = "已存入账号，以后登录就能找到这棵树。";
        } catch (error) { status.textContent = error.message; bind.disabled = false; }
      };
      list.append(hint, bind);
    }
    if (Number.isSafeInteger(user.friendNumber) && user.friendNumber > 0) {
      const saved = currentId && user.trees.some(tree => tree.id === currentId);
      const welcome = document.createElement("div");
      welcome.className = "welcome-card";
      welcome.tabIndex = -1;
      welcome.innerHTML = `<small>✦　枝间 · BRANCHES　✦</small>
        <p>谢谢你，成为枝间的<br>第 <strong>${user.friendNumber}</strong> 位朋友</p>
        <span>${saved ? "树已存好。明年，也回来读读这些信吧。" : "很高兴，在这个冬天遇见你。"}</span>`;
      box.prepend(welcome);
      welcome.focus({ preventScroll: true });
      welcome.scrollIntoView({ block: "nearest" });
    }
    if (user.trees.length) list.insertAdjacentHTML("beforeend", "<span class='muted'>已存入账号的树，换设备登录后也能打开。</span>");
    box.querySelector("#postal-logout").onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await api("account/logout", { key: user.token, body: {} });
        if (postalAccount()?.token === user.token) saveAccount(null);
        if (onChange) {
          onChange();
          return openAccount(app, null, onChange);
        }
        location.replace("./?account=1");
      } catch (error) { status.textContent = error.message; button.disabled = false; }
    };
  }
}
