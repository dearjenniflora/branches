import { posterSize, posterText, treeStyles } from "./poster-config.js?v=3";

import { avatarStyle, mountAvatarPicker } from "./profile.js?v=3";

const font = '"Postal Song", "STSong", "Songti SC", "Noto Serif CJK SC", SimSun, serif';
const imageCache = new Map();
const { width, height, scale } = posterSize;

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("加载超时")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function getImage(url) {
  if (!imageCache.has(url)) {
    const pending = withTimeout(new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    }), 5000).catch(error => {
      imageCache.delete(url);
      throw error;
    });
    imageCache.set(url, pending);
  }
  return imageCache.get(url);
}

async function loadTree(style) {
  // The small copy is normally already cached from the tree page or style picker.
  try { return await getImage(style.full); }
  catch {
    try { return await getImage(style.image); }
    catch { return getImage(style.original); }
  }
}

async function exportPng(canvas) {
  // Keep a real, long-pressable image in embedded WeChat browsers.
  if (canvas.toBlob && !/MicroMessenger/i.test(navigator.userAgent)) {
    const blob = await withTimeout(new Promise(resolve => canvas.toBlob(resolve, "image/png")), 4000)
      .catch(() => null);
    if (blob?.size) return URL.createObjectURL(blob);
  }
  const data = canvas.toDataURL("image/png");
  if (!data.startsWith("data:image/png")) throw new Error();
  return data;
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
    ctx.font = avatar.emoji
      ? '30px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
      : `400 ${radius + 1}px ${font}`;
    ctx.fillStyle = avatar.ink;
    ctx.fillText(avatar.label, x, y + 1, radius * 1.65);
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

    const swatch = document.createElement("img");
    swatch.src = choice.image;
    swatch.alt = "";
    swatch.addEventListener("error", () => { swatch.hidden = true; });
    label.append(input, swatch, document.createTextNode(choice.label));
    container.append(label);
  }
}

export function mountPoster(section, inviteUrl, profile, edit, qrcodegen, saveProfile) {
  if (!inviteUrl.searchParams.has("t") || Array.from(inviteUrl.searchParams).length !== 1 || inviteUrl.hash) {
    throw new Error("分享海报需要好友留言链接。");
  }
  const storageKey = "branches.christmas.poster." + inviteUrl.searchParams.get("t");
  const saved = readSettings(storageKey);
  const state = {
    nickname: profile.name,
    avatar: profile.avatar || "initial",
    tree: Object.prototype.hasOwnProperty.call(treeStyles, saved.tree) ? saved.tree : "classic"
  };
  section.innerHTML = `
    <div class="poster-preview">
      <canvas hidden aria-label="实时分享海报预览" role="img" width="${width * scale}" height="${height * scale}"></canvas>
      <img id="poster-output" alt="带好友留言二维码的分享海报" hidden>
      <div class="poster-progress">
        <p id="poster-status" role="status">2 / 4　加载树和头像…</p>
        <button class="button" type="button" id="poster-retry" hidden>重新生成</button>
      </div>
    </div>
    <div class="poster-controls">
      <div id="poster-custom" hidden>
        <input aria-label="名字" id="poster-nickname" maxlength="30" autocomplete="nickname" placeholder="输入你的名字" required>
        <div data-avatar-picker></div>
        <div class="avatar-status" id="profile-status" role="status"></div>
        <div class="profile-note">保存后，名字和头像也会更新到好友留言页。</div>
      </div>
      <div id="poster-share">
        <div id="poster-trees" class="poster-trees" role="radiogroup" aria-label="圣诞树样式"></div>
        <a id="poster-save" class="button" download="枝间圣诞邮局-分享海报.png" hidden>一键下载高清海报</a>
        <p class="muted" id="poster-tip" hidden>在微信里长按上方图片即可保存</p>
      </div>
    </div>
  `;
  const find = selector => section.querySelector(selector);
  const nicknameInput = find("#poster-nickname");
  const save = find("#poster-save");
  const tip = find("#poster-tip");
  const status = find("#poster-status");
  const progress = find(".poster-progress");
  const retry = find("#poster-retry");
  const canvas = find("canvas");
  const output = find("#poster-output");
  const colors = themeColors();
  const qr = qrcodegen.QrCode.encodeText(inviteUrl.href, qrcodegen.QrCode.Ecc.MEDIUM);
  const glyphs = "来给我的圣诞树挂个祝福吧！长按识别独立域名，不易被封枝间";
  const fonts = document.fonts?.load
    ? withTimeout(Promise.all([400, 600].map(weight => document.fonts.load(`${weight} 32px "Postal Song"`, glyphs))), 1500).catch(() => {})
    : Promise.resolve();
  let version = 0;
  let nextFrame;
  let editing = false;

  function schedulePreview() {
    const revision = ++version;
    const style = treeStyles[state.tree];
    save.hidden = tip.hidden = output.hidden = retry.hidden = true;
    if (output.src.startsWith("blob:")) URL.revokeObjectURL(output.src);
    output.removeAttribute("src");
    save.removeAttribute("href");
    // Keep the current canvas visible while typing, without flashing a loader.
    progress.hidden = editing && !canvas.hidden;
    status.setAttribute("aria-busy", "true");
    status.dataset.step = "2";
    status.textContent = "2 / 4　加载树和头像…";
    if (nextFrame) cancelAnimationFrame(nextFrame);
    nextFrame = requestAnimationFrame(async () => {
      const nickname = state.nickname.trim() || profile.name;
      const avatar = avatarStyle(state.avatar, nickname);
      try {
        const [tree, avatarImage] = await Promise.all([
          loadTree(style),
          avatar.image ? getImage(avatar.image) : null,
          fonts
        ]);
        if (revision !== version) return;
        drawPoster(canvas, { colors, qr, nickname, avatar, avatarImage, tree });
        if (editing) {
          canvas.hidden = false;
          progress.hidden = true;
          return;
        }
        status.dataset.step = "3";
        status.textContent = "3 / 4　绘制高清海报…";
        const src = await exportPng(canvas);
        if (revision !== version) {
          if (src.startsWith("blob:")) URL.revokeObjectURL(src);
          return;
        }
        status.dataset.step = "4";
        status.textContent = "4 / 4　打开成品…";
        output.src = src;
        if (output.decode) await withTimeout(output.decode(), 4000);
        if (revision !== version) return;
        save.href = src;
        progress.hidden = canvas.hidden = true;
        output.hidden = tip.hidden = save.hidden = false;
      } catch {
        if (revision !== version) return;
        canvas.hidden = true;
        progress.hidden = false;
        status.textContent = "海报未能生成，请重试或换一款树。";
        retry.hidden = false;
      } finally {
        if (revision === version) status.removeAttribute("aria-busy");
      }
    });
  }

  function saveStyle() {
    writeSettings(storageKey, { tree: state.tree });
  }

  makeChoices(find("#poster-trees"), Object.entries(treeStyles).map(([id, tree]) => ({ id, ...tree })),
    "poster-tree", state.tree, id => {
      state.tree = id;
      saveStyle();
      schedulePreview();
    });
  nicknameInput.value = state.nickname;
  const message = find("#profile-status");
  nicknameInput.addEventListener("input", () => {
    message.textContent = "";
    state.nickname = nicknameInput.value;
    schedulePreview();
  });
  mountAvatarPicker(find("[data-avatar-picker]"), {
    name: nicknameInput, value: state.avatar, submit: edit,
    onChange(value) {
      if (state.avatar.startsWith("data:")) imageCache.delete(state.avatar);
      state.avatar = value;
      schedulePreview();
    }
  });
  edit.hidden = false;
  edit.addEventListener("click", async () => {
    if (editing) {
      const name = state.nickname.trim();
      if (!name) {
        message.textContent = "请输入你的名字。";
        nicknameInput.focus();
        return;
      }
      if (name !== profile.name || state.avatar !== (profile.avatar || "initial")) {
        const controls = [edit, ...find("#poster-custom").querySelectorAll("button,input")];
        controls.forEach(control => { control.disabled = true; });
        message.textContent = "正在保存…";
        try {
          await saveProfile({ name, avatar: state.avatar });
          message.textContent = "";
        } catch (error) {
          message.textContent = error.message;
          return;
        } finally {
          controls.forEach(control => { control.disabled = false; });
        }
      }
      state.nickname = nicknameInput.value = name;
    }
    editing = !editing;
    edit.textContent = editing ? "保存" : "改昵称头像";
    find("#poster-custom").hidden = !editing;
    find("#poster-share").hidden = editing;
    schedulePreview();
  });
  let tipTimer;
  const normalTip = tip.textContent;
  save.addEventListener("click", () => {
    clearTimeout(tipTimer);
    tip.textContent = "若未开始下载，可长按图片保存";
    tipTimer = setTimeout(() => { tip.textContent = normalTip; }, 3500);
  });
  retry.addEventListener("click", schedulePreview);
  saveStyle();
  schedulePreview();
}
