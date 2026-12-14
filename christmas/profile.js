import { avatarPresets, nicknameParts } from "./poster-config.js?v=1";

export function choose(items, current) {
  const options = items.length > 1 ? items.filter(item => item !== current) : items;
  return options[Math.floor(Math.random() * options.length)];
}

export function randomNickname(current) {
  return choose(nicknameParts.adjectives.flatMap(adjective =>
    nicknameParts.nouns.map(noun => adjective + noun)), current);
}

export function treeTitle(tree) {
  return tree.avatar && !tree.name.endsWith("圣诞树") ? tree.name + "的圣诞树" : tree.name;
}

export function showAvatar(element, id) {
  const preset = avatarPresets.find(candidate => candidate.id === id);
  if (!preset) return;
  element.style.backgroundColor = preset.background;
  element.style.color = preset.ink;
  element.textContent = preset.label;
  if (preset.image) {
    const image = document.createElement("img");
    image.src = new URL(preset.image, import.meta.url);
    image.alt = "";
    image.addEventListener("load", () => element.replaceChildren(image));
  }
  element.hidden = false;
}

export function mountTreeCustomization(form) {
  const container = form.querySelector("[data-tree-customization]");
  if (!container || container.firstElementChild) return;
  container.innerHTML = `
    <details class="tree-customization">
      <summary>自定义名字和头像（选填）</summary>
      <label for="christmasName">名字</label>
      <input id="christmasName" name="name" maxlength="30" placeholder="留空随机取名">
      <label for="christmasAvatar">头像</label>
      <div class="tree-avatar-select">
        <span class="tree-profile-avatar" aria-hidden="true" hidden></span>
        <select id="christmasAvatar" name="avatar"><option value="">随机头像</option></select>
      </div>
      <label for="christmasGreeting">给朋友的邀请语（选填）</label>
      <textarea id="christmasGreeting" name="greeting" rows="2" maxlength="140" placeholder="今年想收到你的一句祝福。"></textarea>
    </details>
  `;
  const select = container.querySelector("select");
  for (const { id, label } of avatarPresets) select.add(new Option(label, id));
  const avatar = container.querySelector(".tree-profile-avatar");
  select.addEventListener("change", () => {
    avatar.hidden = !select.value;
    showAvatar(avatar, select.value);
  });
}

export const createTreeHref = new URL("../?branch=christmas-flow#branch/christmas-post-office", import.meta.url).href;
