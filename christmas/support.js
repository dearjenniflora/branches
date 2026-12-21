import { api, randomUuid } from "./client.js?v=13";

const titles = {
  menu: "有什么需要帮忙的吗？",
  faq: "常见问题",
  help: "联系邮局局长",
  idea: "意见与建议",
  sent: "信已投进局长信箱"
};

function serviceWindow() {
  const dialog = document.createElement("dialog");
  dialog.id = "postal-help-dialog";
  dialog.setAttribute("aria-labelledby", "postal-help-title");
  dialog.innerHTML = `
    <div class="postal-station">
      <button type="button" data-back aria-label="返回服务窗口" hidden>←</button>
      <button type="button" data-close aria-label="关闭服务窗口">×</button>
      <div class="station-mark">✦　圣诞邮局 · 服务窗口　✦</div>
      <h2 id="postal-help-title" tabindex="-1"></h2>
      <div data-view="menu">
        <button type="button" data-to="faq">常见问题</button>
        <button type="button" data-to="help">联系邮局局长</button>
        <button type="button" data-to="idea">意见与建议</button>
      </div>
      <div data-view="faq" hidden>
        <details><summary>换了手机，怎么找回我的树？</summary>
          <p>如果已把树存入账号，点「注册 / 登录」，用原账号登录即可。还没绑定的朋友，请用种树时的浏览器打开，或使用自己保存的私人管理链接。</p></details>
        <details><summary>怎么保存和分享海报？</summary>
          <p>点「生成我的分享海报」，等整张海报出现。在微信里长按图片保存，也可以用手机浏览器下载。生成中断时，请检查网络后重试。</p></details>
        <details><summary>怎么录语音？谁能听到？</summary>
          <p>点「录语音」并允许使用麦克风，或选择一段 30 秒内的录音。文字、照片和语音可以一起寄。只有树主人能打开来信，导出的祝福册也包含录音。匿名时请留意声音可能被认出。</p></details>
        <details><summary>怎么给朋友回信？</summary>
          <p>打开信封或翻开祝福册，点「写回信」。朋友登录寄信时的账号，在「我的回信」收取。早期游客请用原浏览器。没有回邮地址的旧信可以复制回信，需自己转交。</p></details>
        <details><summary>邮局会统计哪些访问记录？</summary>
          <p>邮局用本机随机编号按天统计访问时段、打开环境、页面类型、二维码链接和海报次数。另汇总种树、分享、留言、注册等各步进度，不记录输入的文字、照片或邀请对象。运营人员可查看该浏览器种过的树名和树的账号绑定状态。访客明细不显示微信身份、送信对象、署名、正文或照片。</p></details>
        <details><summary>在哪里读完所有祝福？</summary>
          <p>点「查看祝福」，进入互动圣诞树后点「全部祝福」，翻开祝福册就能免费读完所有来信。在自己的树首页点「导出祝福」，就能预览整本祝福册。打开单封信，点「生成祝福海报」可以单独保存。</p></details>
        <button type="button" data-to="help">还需要帮助？联系局长</button>
      </div>
      <form data-view="write" hidden>
        <label>来信内容
          <textarea name="body" maxlength="600" rows="4" required></textarea>
        </label>
        <label>回信邮箱（选填）
          <input type="email" name="email" autocomplete="email" maxlength="160" placeholder="想收到回信，请留下邮箱">
        </label>
        <p>来信和邮箱仅局长可见。请勿填写密码、兑换码或私人管理链接。</p>
        <p role="alert"></p>
        <button type="submit">寄给局长</button>
      </form>
      <div data-view="sent" hidden>
        <p></p>
        <button type="button" data-close>收好回执</button>
      </div>
      <small>邮局只有一位局长，回信可能会慢一点点。</small>
    </div>`;
  const find = selector => dialog.querySelector(selector);
  const form = find("form");
  const { body, email } = form.elements;
  const title = find("h2");
  const send = find('[type="submit"]');
  const error = find('[role="alert"]');
  const back = find("[data-back]");
  let kind, requestId;
  const drafts = {};

  function view(next) {
    if (kind === "help" || kind === "idea") drafts[kind] = { text: body.value, email: email.value, requestId };
    kind = next;
    const writing = next === "help" || next === "idea";
    title.textContent = titles[next];
    back.hidden = next === "menu" || next === "sent";
    for (const section of dialog.querySelectorAll("[data-view]")) {
      section.hidden = section.dataset.view !== (writing ? "write" : next);
    }
    if (writing) {
      body.value = drafts[next]?.text || "";
      email.value = drafts[next]?.email || "";
      requestId = drafts[next]?.requestId;
      body.placeholder = next === "help" ? "在哪一步遇到了困难？（最多 600 字）" : "希望圣诞邮局多些什么？（最多 600 字）";
      error.textContent = "";
    }
    dialog.scrollTop = 0;
    if (dialog.open) title.focus({ preventScroll: true });
  }

  dialog.addEventListener("keydown", event => event.stopPropagation());
  dialog.onclick = event => {
    const button = event.target.closest("button");
    if (event.target === dialog || button?.hasAttribute("data-close")) dialog.close();
    else if (button === back) view("menu");
    else if (button?.dataset.to) view(button.dataset.to);
  };
  dialog.onclose = () => dialog.remove();
  form.oninput = () => {
    requestId = undefined;
    error.textContent = "";
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (send.disabled) return;
    if (!body.value.trim()) {
      error.textContent = "请先写下想对局长说的话。";
      body.focus();
      return;
    }
    requestId ||= randomUuid();
    error.textContent = "";
    send.disabled = back.disabled = body.readOnly = email.readOnly = true;
    send.textContent = "正在投递…";
    try {
      await api("support", { body: { kind, requestId, body: body.value.trim(), email: email.value.trim() } });
      find('[data-view="sent"] p').textContent = email.value.trim()
        ? "谢谢你的来信，请留意邮箱里的回信。"
        : "谢谢你的来信。你没有留下邮箱，局长能读到这封信，但无法回信。";
      view("sent");
    } catch (reason) {
      error.textContent = reason.message;
    } finally {
      send.disabled = back.disabled = body.readOnly = email.readOnly = false;
      send.textContent = "寄给局长";
    }
  };
  view("menu");
  document.body.append(dialog);
  dialog.showModal();
  title.focus();
}

document.addEventListener("click", event => {
  if (event.target.closest(".postal-help")) serviceWindow();
});
window.addEventListener("hashchange", () => document.querySelector("#postal-help-dialog")?.close());
