import qrcodegen from "./vendor/qrcodegen.js";
import { avatarPresets, nicknameParts, posterSize, posterText, treeStyles } from "./poster-config.js?v=1";

const font = '"Postal Song", "STSong", "Songti SC", "Noto Serif CJK SC", SimSun, serif';
const imageCache = new Map();
const { width, height, scale } = posterSize;

function choose(items, current) {
  const options = items.length > 1 ? items.filter(item => item !== current) : items;
  return options[Math.floor(Math.random() * options.length)];
}

function randomNickname(current) {
  const choices = nicknameParts.adjectives.flatMap(adjective =>
    nicknameParts.nouns.map(noun => adjective + noun));
  return choose(choices, current);
}

function getImage(url) {
  if (!imageCache.has(url)) {
    const pending = new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    }).catch(error => {
      imageCache.delete(url);
      throw error;
    });
    imageCache.set(url, pending);
  }
  return imageCache.get(url);
}

function readSettings(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}

function writeSettings(key, state) {
  try { localStorage.setItem(key, JSON.stringify(state)); } catch {}
}

function themeColors() {
  const properties = getComputedStyle(document.documentElement);
  const read = name => properties.getPropertyValue("--postal-" + name).trim();
  return {
    night: read("night"), deep: read("deep"), blue: read("blue"), white: read("white"),
    gold: read("gold"), brass: read("brass"), line: read("line")
  };
}

function paintNight(ctx, colors) {
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, colors.night);
  gradient.addColorStop(1, colors.deep);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(width / 2, 575, 35, width / 2, 575, 575);
  glow.addColorStop(0, colors.blue);
  glow.addColorStop(1, colors.blue + "00");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  let seed = 21473;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  ctx.save();
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 305; i++) {
    const x = 30 + random() * (width - 60);
    const y = 30 + random() * (height - 60);
    const size = .33 + Math.pow(random(), 3.5) * 2.5;
    const alpha = .14 + random() * .60;
    if (y > 805 || (y < 265 && x > 70 && x < 680)) continue;
    ctx.globalAlpha = alpha * (x > 210 && x < 550 ? .6 : 1);
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = colors.line;
  ctx.lineWidth = 1;
  ctx.strokeRect(23.5, 23.5, width - 47, height - 47);
  ctx.fillStyle = colors.gold;
  for (const x of [39, width - 39]) {
    for (const y of [39, height - 39]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x + 2, y - 2);
      ctx.lineTo(x + 6, y);
      ctx.lineTo(x + 2, y + 2);
      ctx.lineTo(x, y + 6);
      ctx.lineTo(x - 2, y + 2);
      ctx.lineTo(x - 6, y);
      ctx.lineTo(x - 2, y - 2);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function paintAvatar(ctx, avatar, avatarImage, x, y, radius) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.clip();
  ctx.fillStyle = avatar.background;
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  if (avatarImage) {
    const crop = Math.min(avatarImage.naturalWidth, avatarImage.naturalHeight);
    ctx.drawImage(avatarImage, (avatarImage.naturalWidth - crop) / 2, (avatarImage.naturalHeight - crop) / 2,
      crop, crop, x - radius, y - radius, radius * 2, radius * 2);
  } else {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `400 ${radius + 1}px ${font}`;
    ctx.fillStyle = avatar.ink;
    ctx.fillText(avatar.label, x, y + 1);
  }
  ctx.restore();
}

function paintIdentity(ctx, colors, nickname, avatar, avatarImage) {
  ctx.font = `400 29px ${font}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const nameWidth = Math.min(340, ctx.measureText(nickname).width);
  const left = (width - nameWidth - 63) / 2;
  paintAvatar(ctx, avatar, avatarImage, left + 23, 82, 23);
  ctx.strokeStyle = colors.brass;
  ctx.beginPath();
  ctx.arc(left + 23, 82, 24.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = colors.white;
  ctx.fillText(nickname, left + 63, 83, nameWidth);
}

function paintHeadline(ctx, colors) {
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = colors.white;
  ctx.font = `400 53px ${font}`;
  ctx.fillText(posterText.firstLine, width / 2, 173);

  ctx.font = `600 87px ${font}`;
  ctx.textAlign = "left";
  const words = posterText.secondLine.map(part => ctx.measureText(part));
  const total = words.reduce((sum, word) => sum + word.width, 0);
  const last = words[words.length - 1];
  const left = -(words[0].actualBoundingBoxLeft || 0);
  const right = total - last.width + (last.actualBoundingBoxRight || last.width);
  let x = (width - left - right) / 2;
  posterText.secondLine.forEach((part, index) => {
    ctx.fillStyle = index === 1 ? colors.gold : colors.white;
    ctx.fillText(part, x, 264);
    x += words[index].width;
  });
}

function paintQr(ctx, qr, colors, x, y) {
  // Four quiet modules surround the code, with all module edges on whole pixels.
  const module = Math.floor(143 / (qr.size + 8));
  const side = (qr.size + 8) * module;
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(x, y, side, side);
  ctx.fillStyle = colors.deep;
  for (let row = 0; row < qr.size; row++) {
    for (let column = 0; column < qr.size; column++) {
      if (qr.getModule(column, row)) ctx.fillRect(x + (column + 4) * module, y + (row + 4) * module, module, module);
    }
  }
  return side;
}

function paintSharing(ctx, colors, qr, nickname) {
  const x = 112;
  const y = 810;
  const side = paintQr(ctx, qr, colors, x, y);
  const textX = x + side + 29;
  ctx.textAlign = "left";
  ctx.fillStyle = colors.white;
  ctx.font = `600 33px ${font}`;
  ctx.fillText(posterText.scan, textX, 854);
  ctx.font = `400 30px ${font}`;
  ctx.fillText(posterText.invitation(nickname), textX, 894, width - textX - 76);
  ctx.fillStyle = colors.brass;
  ctx.font = `400 22px ${font}`;
  ctx.fillText(posterText.subline, textX, 927);

  ctx.textAlign = "center";
  ctx.fillStyle = colors.gold;
  ctx.font = `600 22px ${font}`;
  ctx.fillText(posterText.brand, width / 2, 966);
}

function drawPoster(canvas, { colors, qr, nickname, avatar, avatarImage, tree }) {
  const ctx = canvas.getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  paintNight(ctx, colors);
  paintIdentity(ctx, colors, nickname, avatar, avatarImage);
  paintHeadline(ctx, colors);
  const treeHeight = 525;
  const treeWidth = tree.naturalWidth * treeHeight / tree.naturalHeight;
  ctx.drawImage(tree, (width - treeWidth) / 2, 281, treeWidth, treeHeight);
  paintSharing(ctx, colors, qr, nickname);
}

function makeChoices(container, choices, name, selected, onChange) {
  for (const choice of choices) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = name;
    input.value = choice.id;
    input.checked = choice.id === selected;
    input.setAttribute("aria-label", choice.label);
    input.addEventListener("change", () => onChange(choice.id));

    let swatch;
    if (choice.image) {
      swatch = document.createElement("img");
      swatch.src = new URL(choice.image, import.meta.url);
      swatch.alt = "";
    } else {
      swatch = document.createElement("span");
      swatch.textContent = choice.label;
      swatch.style.backgroundColor = choice.background;
      swatch.style.color = choice.ink;
    }
    label.append(input, swatch);
    if (name === "poster-tree") label.append(document.createTextNode(choice.label));
    container.append(label);
  }
}

export function mountPoster(section, inviteUrl) {
  if (!inviteUrl.searchParams.has("t") || Array.from(inviteUrl.searchParams).length !== 1 || inviteUrl.hash) {
    throw new Error("分享海报需要好友留言链接。");
  }
  const storageKey = "branches.christmas.poster." + inviteUrl.searchParams.get("t");
  const saved = readSettings(storageKey);
  const defaultNickname = randomNickname();
  const state = {
    nickname: typeof saved.nickname === "string" ? saved.nickname.slice(0, 18) : defaultNickname,
    avatar: avatarPresets.some(item => item.id === saved.avatar) ? saved.avatar : choose(avatarPresets).id,
    tree: Object.prototype.hasOwnProperty.call(treeStyles, saved.tree) ? saved.tree : "classic"
  };
  section.innerHTML = `
    <h2 id="poster-heading" tabindex="-1">制作分享海报</h2>
    <div class="poster-editor-grid">
      <div class="poster-controls">
        <label for="poster-nickname">海报昵称</label>
        <div class="poster-name-row">
          <input id="poster-nickname" maxlength="18" autocomplete="off">
          <button class="button" type="button" id="poster-random-name">随机昵称</button>
        </div>
        <fieldset>
          <legend>头像</legend>
          <div id="poster-avatars" class="poster-avatars"></div>
          <button class="plain" type="button" id="poster-random-avatar">随机头像</button>
        </fieldset>
        <fieldset>
          <legend>圣诞树样式</legend>
          <div id="poster-trees" class="poster-trees"></div>
        </fieldset>
      </div>
      <div class="poster-preview">
        <canvas aria-label="实时分享海报预览" role="img" width="${width * scale}" height="${height * scale}"></canvas>
        <button class="button" type="button" id="poster-save" disabled>生成高清海报</button>
        <p id="poster-status" role="status"></p>
      </div>
    </div>
    <div class="poster-output" hidden>
      <h3 tabindex="-1">保存分享海报</h3>
      <p>在微信里长按图片保存，也可以下载 PNG。</p>
      <img alt="带好友留言二维码的分享海报">
      <a class="button" download="枝间圣诞邮局-分享海报.png">下载 PNG</a>
    </div>
  `;
  const find = selector => section.querySelector(selector);
  const nicknameInput = find("#poster-nickname");
  const save = find("#poster-save");
  const status = find("#poster-status");
  const canvas = find("canvas");
  const output = find(".poster-output");
  const colors = themeColors();
  const qr = qrcodegen.QrCode.encodeText(inviteUrl.href, qrcodegen.QrCode.Ecc.MEDIUM);
  const glyphs = "来给我的圣诞树挂个祝福吧！长按识别独立域名，不易被封枝间";
  const fonts = document.fonts
    ? Promise.all([400, 600].map(weight => document.fonts.load(`${weight} 32px "Postal Song"`, glyphs))).catch(() => {})
    : Promise.resolve();
  let version = 0;
  let nextFrame;

  function schedulePreview() {
    const revision = ++version;
    save.disabled = true;
    output.hidden = true;
    if (nextFrame) cancelAnimationFrame(nextFrame);
    nextFrame = requestAnimationFrame(async () => {
      const avatar = avatarPresets.find(item => item.id === state.avatar);
      const nickname = state.nickname.trim() || defaultNickname;
      try {
        const [tree, avatarImage] = await Promise.all([
          getImage(treeStyles[state.tree].image),
          avatar.image ? getImage(new URL(avatar.image, import.meta.url)).catch(() => null) : null,
          fonts
        ]);
        if (revision !== version) return;
        drawPoster(canvas, { colors, qr, nickname, avatar, avatarImage, tree });
        status.textContent = "";
        save.disabled = false;
      } catch {
        if (revision === version) status.textContent = "素材暂时无法加载，请切换树款或刷新后重试。";
      }
    });
  }

  function change(field, value) {
    state[field] = value;
    writeSettings(storageKey, state);
    schedulePreview();
  }

  makeChoices(find("#poster-avatars"), avatarPresets, "poster-avatar", state.avatar, id => change("avatar", id));
  makeChoices(find("#poster-trees"), Object.entries(treeStyles).map(([id, tree]) => ({ id, ...tree })),
    "poster-tree", state.tree, id => change("tree", id));
  nicknameInput.value = state.nickname;
  nicknameInput.addEventListener("input", () => change("nickname", nicknameInput.value));
  find("#poster-random-name").addEventListener("click", () => {
    nicknameInput.value = randomNickname(state.nickname);
    change("nickname", nicknameInput.value);
  });
  find("#poster-random-avatar").addEventListener("click", () => {
    const id = choose(avatarPresets.map(item => item.id), state.avatar);
    find(`input[name="poster-avatar"][value="${id}"]`).checked = true;
    change("avatar", id);
  });
  save.addEventListener("click", () => {
    try {
      const png = canvas.toDataURL("image/png");
      if (png === "data:,") throw new Error();
      output.querySelector("img").src = png;
      output.querySelector("a").href = png;
      output.hidden = false;
      output.querySelector("h3").focus();
    } catch {
      status.textContent = "暂时无法生成图片，请刷新后重试。";
    }
  });
  writeSettings(storageKey, state);
  schedulePreview();
}
