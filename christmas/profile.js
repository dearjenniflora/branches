import { lightTree } from "./feedback.js?v=1";
import { avatarSize, isEmoji, jpegPrefix, maxAvatarLength } from "./avatar-format.js";
import { legacyAvatars } from "./poster-config.js?v=3";

export function treeTitle(tree) {
  return tree.avatar && !tree.name.endsWith("圣诞树") ? tree.name + "的圣诞树" : tree.name;
}

export function avatarStyle(value, name) {
  const legacy = legacyAvatars.find(item => item.id === value);
  if (legacy) return legacy;
  const emoji = isEmoji(value);
  return {
    background: "#354764", ink: "#f8efdd", emoji,
    label: emoji ? value : Array.from(name.trim())[0] || "＋",
    image: value?.startsWith(jpegPrefix) ? value : null
  };
}

export function showAvatar(element, value, name) {
  const avatar = avatarStyle(value, name);
  element.style.backgroundColor = avatar.background;
  element.style.color = avatar.ink;
  element.textContent = avatar.label;
  if (avatar.image) {
    const image = new Image();
    image.alt = "";
    image.src = avatar.image;
    element.replaceChildren(image);
  }
  element.hidden = false;
}

async function thumbnail(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error("请选择 20 MB 以内的图片。");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (!side || file.type === "image/svg+xml") throw new Error();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = avatarSize;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#354764";
    ctx.fillRect(0, 0, avatarSize, avatarSize);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2,
      side, side, 0, 0, avatarSize, avatarSize);
    for (const quality of [.9, .78, .6, .45]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.startsWith(jpegPrefix) && data.length <= maxAvatarLength) return data;
    }
    throw new Error();
  } catch {
    throw new Error("图片无法读取，请换一张 JPG 或 PNG 图片。");
  } finally {
    URL.revokeObjectURL(url);
  }
}

const symbols = "🎄 🎅 🦌 ⛄️ 🎁 🔔 ❄️ 🌟 🕯️ 🧸 🍪 🍎 🐱 🐶 🐰 🦊 🐼 🐧 🌙 🌷 🍀 💌 ❤️ ✨".split(" ");

export function mountAvatarPicker(container, { name, value, submit, onChange }) {
  container.innerHTML = `
    <div class="avatar-actions">
      <button type="button" class="tree-profile-avatar" aria-label="选择头像"></button>
      <input type="hidden" name="avatar">
      <button type="button" data-emoji>选 emoji</button>
      <button type="button" data-photo>上传图片</button>
      <input type="file" accept="image/*" aria-label="上传头像" hidden>
    </div>
    <div class="avatar-status" role="status"></div>
    <dialog class="emoji-picker" aria-label="选择头像">
      <div class="emoji-head">选择头像<button type="button" data-close>关闭</button></div>
      <div class="emoji-list"></div>
      <div class="emoji-input">
        <input type="text" aria-label="输入 emoji" maxlength="64" placeholder="也可以粘贴一个 emoji">
        <button type="button" data-apply>使用</button>
      </div>
      <div class="avatar-status" role="status"></div>
      <button type="button" data-initial>用名字首字</button>
    </dialog>
  `;
  const find = selector => container.querySelector(selector);
  const field = find("[name=avatar]");
  const file = find("[type=file]");
  const status = find(".avatar-status");
  const dialog = find("dialog");
  const text = find("[type=text]");
  const warning = find("dialog .avatar-status");
  function preview() {
    showAvatar(find(".tree-profile-avatar"), field.value, name.value);
    find("[data-emoji]").setAttribute("aria-pressed", String(isEmoji(field.value)));
    find("[data-photo]").setAttribute("aria-pressed", String(field.value.startsWith(jpegPrefix)));
  }
  field.value = value || "initial";
  preview();
  name.addEventListener("input", () => { if (field.value === "initial") preview(); });

  function close() {
    if (dialog.close) dialog.close();
    else dialog.removeAttribute("open");
  }
  function choose(avatar) {
    field.value = avatar;
    status.textContent = "";
    preview();
    if (dialog.open) close();
    const icon = find(".tree-profile-avatar");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      icon.animate?.([{ transform: "scale(.8)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }], 320);
    }
    onChange?.(avatar);
  }
  for (const symbol of symbols) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = symbol;
    button.addEventListener("click", () => choose(symbol));
    find(".emoji-list").append(button);
  }
  find("[data-emoji]").addEventListener("click", () => {
    text.value = warning.textContent = "";
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute("open", "");
  });
  find("[data-initial]").addEventListener("click", () => choose("initial"));
  find("[data-close]").addEventListener("click", close);
  function applyEmoji() {
    const symbol = text.value.trim();
    if (isEmoji(symbol)) choose(symbol);
    else warning.textContent = "请输入一个 emoji。";
  }
  find("[data-apply]").addEventListener("click", applyEmoji);
  text.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      applyEmoji();
    }
  });
  find(".tree-profile-avatar").addEventListener("click", () => find("[data-emoji]").click());
  find("[data-photo]").addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const photo = file.files[0];
    if (!photo) return;
    file.value = "";
    const buttons = [submit, ...container.querySelectorAll(".avatar-actions button")];
    buttons.forEach(button => { button.disabled = true; });
    status.textContent = "正在处理头像…";
    try {
      choose(await thumbnail(photo));
    } catch (error) {
      status.textContent = error.message;
    } finally {
      buttons.forEach(button => { button.disabled = false; });
    }
  });
}

export function mountTreeCustomization(form) {
  const container = form.querySelector("[data-tree-customization]");
  if (!container || container.firstElementChild) return;
  container.innerHTML = `
    <div class="tree-customization">
      <input id="christmasName" aria-label="名字" name="name" maxlength="30" required placeholder="输入你的名字" autocomplete="nickname">
      <div data-avatar-picker></div>
      <div class="profile-note">名字和头像会显示在海报和好友留言页。</div>
      <details>
        <summary>给朋友的邀请语（选填）</summary>
        <textarea aria-label="给朋友的邀请语" name="greeting" rows="2" maxlength="140" placeholder="今年想收到你的一句祝福。"></textarea>
      </details>
    </div>
  `;
  const spark = lightTree(document.querySelector(".christmas-branch-hero .postal-tree"));
  container.querySelector("#christmasName").addEventListener("input", event => {
    const hasName = Boolean(event.target.value.trim());
    if (hasName && !form.hasAttribute("data-named")) spark?.();
    form.toggleAttribute("data-named", hasName);
  });
  mountAvatarPicker(container.querySelector("[data-avatar-picker]"), {
    name: container.querySelector("#christmasName"), submit: form.querySelector("[type=submit]")
  });
}

export const createTreeHref = new URL("../?branch=christmas-flow#branch/christmas-post-office", import.meta.url).href;
