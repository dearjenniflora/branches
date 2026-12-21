import { progress, resumeProgress, api, activityLink, postalAccount, saveAccount, savedTrees } from "./client.js?v=20";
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

export async function welcome(planting = false) {
  if (postalAccount() || document.querySelector(".postal-auth-gate[open]")) return;
  return requestLogin(planting ? "种树" : "进入圣诞邮局", planting ? "plant" : true).catch(() => null);
}

export function requestLogin(intent, entry = false) {
  return new Promise((resolve, reject) => {
    if (!document.querySelector("link[data-postal-gate]")) {
      const style = document.createElement("link");
      style.rel = "stylesheet";
      style.dataset.postalGate = "";
      style.href = new URL("./auth-gate.css?v=2", import.meta.url);
      document.head.append(style);
    }
    const dialog = document.createElement("dialog");
    dialog.className = "postal-auth-gate";
    dialog.setAttribute("aria-label", "注册或登录后" + intent);
    const host = document.createElement("div");
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.hidden = entry === "plant";
    cancel.textContent = entry ? "先看看" : "返回修改";
    dialog.append(host, cancel);
    document.body.append(dialog);
    cancel.onclick = () => dialog.close();
    dialog.oncancel = event => {
      if (cancel.disabled || entry === "plant") event.preventDefault();
    };
    const leave = () => dialog.close();
    if (entry) window.addEventListener("hashchange", leave);
    dialog.onclose = () => {
      window.removeEventListener("hashchange", leave);
      dialog.remove();
      reject(new Error("尚未" + intent + "，填写的内容还在本页。"));
    };
    function finish(user) {
      if (!dialog.open) return;
      const done = () => { resolve(user); dialog.close(); };
      if (!user.friendNumber) return done();
      host.innerHTML = '<section><h1>欢迎来到圣诞邮局</h1><p></p><button type="button" class="button"></button></section>';
      host.querySelector("p").textContent = "谢谢你，成为枝间圣诞邮局的第 " + user.friendNumber + " 位朋友。";
      const next = host.querySelector("button");
      cancel.hidden = true;
      dialog.oncancel = event => { event.preventDefault(); done(); };
      next.textContent = entry === "plant" ? "去种我的圣诞树" : entry ? "进入圣诞邮局" : "继续" + intent;
      next.onclick = done;
      next.focus();
    }
    openAccount(host, null, null, finish, { intent, cancel, entry }).catch(error => {
      reject(error);
      dialog.close();
    });
    dialog.showModal();
  });
}

export async function openAccount(app, currentId, onChange, onSignedIn, gate) {
  if (!gate && !onChange) document.title = "我的账号 · 枝间";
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
  box.innerHTML = `<p class="muted">枝间、提问箱和圣诞邮局共用一个账号。<br>游客也可以匿名提问。</p>
    <form id="postal-auth">
      <label for="postal-user">邮箱</label>
      <input id="postal-user" name="username" placeholder="请输入邮箱" inputmode="email" required autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="254" autocorrect="off">
      <label for="postal-password">密码</label>
      <input id="postal-password" name="password" type="password" autocomplete="current-password" required minlength="10" maxlength="128" placeholder="至少 10 位，请单独设置">
      <p class="muted" id="postal-password-hint">新邮箱将自动注册。邮箱加密保存，仅管理员可查看。请核对邮箱并记好密码，暂不支持找回。</p>
      <button type="submit" class="button"></button>
    </form>`;
  const form = box.querySelector("form");
  const info = document.createElement("p");
  info.className = "muted";
  info.hidden = true;
  info.textContent = "收到回信时默认发邮件提醒，可在邮件中退订。";
  form.querySelector("[type=submit]").before(info);
  api("alerts").then(data => { info.hidden = !data.available; }).catch(() => {});
  const submit = form.querySelector("[type=submit]");
  const login = form.elements.username;
  const pass = form.querySelector("#postal-password");
  const pending = currentId
    ? savedTrees().find(([id, tree]) => id === currentId && !tree.account && !tree.bound)?.[1] : null;
  const joining = pending && resumeProgress("join",currentId,3);
  const note = document.createElement("p");
  note.id = "binding-note";
  note.textContent = pending ? "将「" + pending.name + "」的圣诞树存入此账号，绑定后无法改绑。" : "";
  submit.before(note);
  note.hidden = !pending;
  if (gate) {
    app.querySelector("h1").textContent = gate.entry ? "注册 / 登录" : "登录后" + gate.intent;
    const description = document.createElement("p");
    description.textContent = gate.entry === "plant" ? "快来种下自己的圣诞树吧！已有圣诞树的朋友，登录后会直接回到自己的树。" : gate.entry ? "登录后，换部手机也能找到你的树和回信。" : gate.intent === "种树" ? "新树自动存入账号，换手机也能找回。已有树的账号会直接打开原树。" :
      gate.intent === "送出祝福" ? "登录后可以收回信。选择匿名时，树主人看不到你的身份。" :
      "登录后继续，刚才写的内容会保留在本页。";
    box.querySelector(":scope > p")?.remove();
    box.before(description);
  }
  submit.textContent = pending ? "登录并保存这棵树" : gate && !gate.entry ? "登录并" + gate.intent : "登录 / 自动注册";
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const username = login.value.trim().toLowerCase();
    if (!username) {
      status.textContent = "请输入完整的邮箱地址。";
      return;
    }
    submit.disabled = true;
    if (gate) gate.cancel.disabled = true;
    status.textContent = "正在登录…";
    try {
      if (joining) progress("join",4);
      const proof = await passwordProof(username, pass.value);
      const user = await api("account/enter", { body: { username, proof } });
      form.reset();
      if (pending && !user.trees.length) {
        if (joining) progress("join",5);
        // Keep the new login even if the separate tree binding must be retried.
        saveAccount(user);
        status.textContent = "已登录，正在保存圣诞树…";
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
          status.textContent = "已登录，尚未确认树已存入账号。" + error.message;
        }
      } else showAccount(user);
    } catch (error) {
      if (joining) progress("join",4,"error");
      status.textContent = error.message;
    }
    finally {
      submit.disabled = false;
      if (gate) gate.cancel.disabled = false;
    }
  };

  function showAccount(user) {
    saveAccount(user);
    if (gate) return onSignedIn(user);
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
      if (tree.account || tree.bound) continue;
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
