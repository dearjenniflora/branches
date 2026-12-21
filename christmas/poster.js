import { countVisit, progress } from "./client.js?v=16";
import { posterSize, posterText, plantingText, treeStyles } from "./poster-config.js?v=8";

import { avatarStyle, mountAvatarPicker } from "./profile.js?v=5";

const font = '"Postal Song", "STSong", "Songti SC", "Noto Serif CJK SC", SimSun, serif';
const imageCache = new Map();
const { width, height, scale } = posterSize;
const captionFont = `"Postal Lines", ${font}`;
const captionReady = (async () => {
  if (!window.FontFace || !document.fonts) return;
  const url = new URL("./assets/postal-lines.woff2", import.meta.url);
  const face = new FontFace("Postal Lines", `local("STSong"), local("华文宋体"), url("${url}")`);
  document.fonts.add(await face.load());
})().catch(() => {});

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
    if (blob?.size) return { src: URL.createObjectURL(blob), blob };
  }
  const data = canvas.toDataURL("image/png");
  if (!data.startsWith("data:image/png")) throw new Error();
  return { src: data };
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
    if (y > 805 || (y < 297 && x > 70 && x < 680)) continue;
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

function paintPostmark(ctx, colors) {
  ctx.save();
  ctx.translate(width / 2, 76);
  ctx.strokeStyle = colors.brass;
  ctx.fillStyle = colors.gold;
  ctx.lineWidth = 1;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 108, 0);
    ctx.lineTo(side * 164, 0);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const radius = i % 2 ? 2.5 : 8;
      ctx.lineTo(side * 93 + radius * Math.cos(i * Math.PI / 4), radius * Math.sin(i * Math.PI / 4));
    }
    ctx.fill();
  }
  ctx.font = '400 23px ' + font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("圣 诞 邮 局", 0, 1);
  ctx.restore();
}

function paintHeadline(ctx, colors, copy) {
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = colors.white;
  ctx.font = `400 51px ${font}`;
  ctx.fillText(copy.firstLine, width / 2 + (copy.firstLine.endsWith("，") ? 12 : 0), 165);

  ctx.font = `600 82px ${font}`;
  ctx.textAlign = "left";
  const words = copy.secondLine.map(part => ctx.measureText(part));
  const total = words.reduce((sum, word) => sum + word.width, 0);
  const last = words[words.length - 1];
  const left = -(words[0].actualBoundingBoxLeft || 0);
  const right = total - last.width + (last.actualBoundingBoxRight || last.width);
  let x = (width - left - right) / 2;
  copy.secondLine.forEach((part, index) => {
    ctx.fillStyle = index === 1 ? colors.gold : colors.white;
    ctx.fillText(part, x, 246);
    x += words[index].width;
  });
  ctx.textAlign = "center";
  ctx.fillStyle = colors.gold;
  ctx.font = `400 25px ${captionFont}`;
  ctx.fillText(copy.tagline, width / 2, 287);
}

function paintQr(ctx, qr, colors, x, y, maxSide) {
  // Four quiet modules surround the code, with all module edges on whole pixels.
  const module = Math.floor(maxSide / (qr.size + 8));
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

function paintSharing(ctx, colors, qr, nickname, copy) {
  const planting = copy === plantingText;
  const x = planting ? 120 : 112;
  const y = planting ? 767 : 810;
  const side = paintQr(ctx, qr, colors, x, y, planting ? 180 : 143);
  const textX = x + side + 29;
  const centerY = y + side / 2;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = colors.white;
  ctx.font = `600 33px ${font}`;
  const invitation = copy.invitation?.(nickname);
  ctx.fillText(copy.scan, textX, centerY - (invitation ? 36 : 20));
  if (invitation) {
    ctx.font = `400 30px ${font}`;
    ctx.fillText(invitation, textX, centerY + 2, width - textX - 76);
  }
  ctx.fillStyle = colors.gold;
  ctx.font = `400 24px ${captionFont}`;
  ctx.fillText(copy.prompt, textX, centerY + (invitation ? 38 : 21), width - textX - 76);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = colors.gold;
  ctx.font = `600 22px ${font}`;
  ctx.fillText(copy.brand, width / 2, 966);
}

function drawPoster(canvas, { colors, qr, nickname, avatar, avatarImage, tree, planting }) {
  const ctx = canvas.getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  paintNight(ctx, colors);
  const copy = planting ? plantingText : posterText;
  if (planting) paintPostmark(ctx, colors);
  else paintIdentity(ctx, colors, nickname, avatar, avatarImage);
  paintHeadline(ctx, colors, copy);
  const treeHeight = planting ? 470 : 518;
  const treeWidth = tree.naturalWidth * treeHeight / tree.naturalHeight;
  ctx.drawImage(tree, (width - treeWidth) / 2, 293, treeWidth, treeHeight);
  paintSharing(ctx, colors, qr, nickname, copy);
}

export function mountPoster(section, inviteUrl, profile, edit, qrcodegen, saveProfile, meter, afterShare, onReady) {
  if (!inviteUrl.searchParams.has("t") || Array.from(inviteUrl.searchParams).length !== 1 || inviteUrl.hash) {
    throw new Error("分享海报需要好友留言链接。");
  }
  const state = { nickname: profile.name, avatar: profile.avatar || "initial" };
  const preview = section.querySelector(".poster-preview");
  preview.insertAdjacentHTML("afterbegin", `
    <canvas hidden aria-label="实时分享海报预览" role="img" width="${width * scale}" height="${height * scale}"></canvas>
    <img id="poster-output" alt="带好友留言二维码的分享海报" hidden>
  `);
  section.querySelector(".poster-controls").innerHTML = `
      <div id="poster-custom" hidden>
        <div data-avatar-picker></div>
        <input aria-label="名字" id="poster-nickname" maxlength="30" autocomplete="nickname" placeholder="输入你的名字" required>
        <div class="avatar-status" id="profile-status" role="status"></div>
        <div class="profile-note">保存后，名字和头像也会更新到好友留言页。</div>
      </div>
      <div id="poster-share">
        <p id="poster-tip">微信中<strong>长按上方图片</strong>即可保存</p>
        <div class="poster-send">
          <button class="button" type="button" id="poster-native" hidden>分享海报</button>
          <button class="button" type="button" id="poster-done">我已分享</button>
        </div>
        <p class="muted" role="status" id="poster-share-status"></p>
        <a id="poster-save" download="枝间圣诞邮局-分享海报.png">打开浏览器下载高清海报</a>
        <p id="poster-browser-help" class="muted" hidden>如需在浏览器下载，请到「管理圣诞树」复制私人管理链接，在浏览器打开并重新生成海报。请勿转发私人链接。</p>
      </div>
  `;
  const find = selector => section.querySelector(selector);
  const native = find("#poster-native");
  const done = find("#poster-done");
  const feedback = find("#poster-share-status");
  let file;
  function offerShare(blob) {
    file = null;
    feedback.textContent = "";
    if (blob && navigator.share && navigator.canShare && window.File) {
      try {
        const png = new File([blob], "枝间圣诞邮局.png", { type: "image/png" });
        if (navigator.canShare({ files: [png] })) file = png;
      } catch {}
    }
    native.hidden = !file;
    done.classList.toggle("secondary", !!file);
  }
  done.onclick = () => { progress("poster",4,"manual"); afterShare(); };
  native.onclick = async () => {
    if (!file || native.disabled) return;
    native.disabled = done.disabled = true;
    const sent = file;
    try {
      // Share only the rendered invitation. Never include the owner URL.
      progress("poster",3,"native");
      await navigator.share({ files: [sent] });
      progress("poster",4,"shared");
      if (sent === file && !share.hidden) afterShare();
    } catch (error) {
      if (error.name !== "AbortError") feedback.textContent = "请长按或下载海报，分享后点「我已分享」。";
    } finally {
      native.disabled = done.disabled = false;
    }
  };
  const nicknameInput = find("#poster-nickname");
  const save = find("#poster-save");
  save.addEventListener("click",()=>progress("poster",3,"download"));
  const share = find("#poster-share");
  const help = find("#poster-browser-help");
  const retry = find("#poster-retry");
  const canvas = find("canvas");
  const output = find("#poster-output");
  const colors = themeColors();
  const tagged = new URL(inviteUrl);
  tagged.searchParams.set("from", "qr");
  const qr = qrcodegen.QrCode.encodeText(tagged.href, qrcodegen.QrCode.Ecc.MEDIUM);
  // Start at the site's root. Never inherit an invitation, account token or owner fragment.
  const plantingUrl = new URL(plantingText.destination, location.origin);
  const plantQr = qrcodegen.QrCode.encodeText(plantingUrl.href, qrcodegen.QrCode.Ecc.MEDIUM);
  const modes = section.querySelector(".poster-modes");
  modes.hidden = false;
  let planting = false;
  const inviteHelp = help.textContent;
  modes.addEventListener("click", event => {
    const mode = event.target.closest("[data-poster]");
    if (!mode || editing || native.disabled) return;
    const next = mode.dataset.poster === "plant";
    if (next === planting) return;
    planting = next;
    for (const button of modes.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button === mode));
    }
    help.textContent = planting ? "微信中请长按图片保存，或在手机浏览器打开邮局下载。" : inviteHelp;
    save.download = planting ? "枝间圣诞邮局-种树邀请.png" : "枝间圣诞邮局-分享海报.png";
    output.alt = planting ? "种下圣诞树，等朋友来写信。长按识别二维码" : "带好友留言二维码的分享海报";
    schedulePreview();
  });
  const glyphs = [plantingText.firstLine, ...plantingText.secondLine, plantingText.scan,
    plantingText.prompt, posterText.firstLine, ...posterText.secondLine, posterText.scan,
    posterText.invitation(""), posterText.brand].join("");
  const fonts = document.fonts?.load
    ? withTimeout(Promise.all([captionReady, ...[400, 600].map(weight =>
        document.fonts.load(`${weight} 32px "Postal Song"`, glyphs))]), 1500).catch(() => {})
    : Promise.resolve();
  let version = 0;
  let nextFrame;
  let editing = false;

  function schedulePreview(first = false) {
    const revision = ++version;
    share.hidden = output.hidden = retry.hidden = help.hidden = true;
    if (save.hasAttribute("aria-expanded")) save.setAttribute("aria-expanded", "false");
    if (!editing) {
      if (!first) meter.start();
      meter.done(1);
      edit.hidden = canvas.hidden = true;
      if (output.src.startsWith("blob:")) URL.revokeObjectURL(output.src);
      output.removeAttribute("src");
      save.removeAttribute("href");
    } else {
      meter.stop();
      canvas.hidden = false;
    }
    if (nextFrame) cancelAnimationFrame(nextFrame);
    nextFrame = requestAnimationFrame(async () => {
      const nickname = state.nickname.trim() || profile.name;
      const avatar = avatarStyle(state.avatar, nickname);
      try {
        const [tree, avatarImage] = await Promise.all([
          loadTree(treeStyles.classic),
          !planting && avatar.image ? getImage(avatar.image) : null,
          fonts
        ]);
        if (revision !== version) return;
        if (!editing) meter.done(2);
        drawPoster(canvas, { colors, qr: planting ? plantQr : qr, nickname, avatar, avatarImage, tree, planting });
        if (editing) return;
        const { src, blob } = await exportPng(canvas);
        if (revision !== version) {
          if (src.startsWith("blob:")) URL.revokeObjectURL(src);
          return;
        }
        meter.done(3);
        output.src = src;
        if (output.decode) await withTimeout(output.decode(), 4000);
        if (revision !== version) return;
        if (!await meter.finish() || revision !== version) return;
        meter.stop();
        offerShare(blob);
        save.href = src;
        output.hidden = share.hidden = false;
        edit.hidden = planting;
        countVisit("poster");
        progress("poster",3);
        onReady?.();
      } catch {
        if (revision !== version) return;
        canvas.hidden = true;
        progress("poster",2,"error");
        meter.stop("海报未能生成，请检查网络后重试。");
        retry.hidden = false;
      }
    });
  }

  nicknameInput.value = state.nickname;
  const message = find("#profile-status");
  nicknameInput.addEventListener("input", () => {
    message.textContent = "";
    state.nickname = nicknameInput.value;
    schedulePreview();
  });
  const picker = find("[data-avatar-picker]");
  const resetPicker = mountAvatarPicker(picker, {
    name: nicknameInput, value: state.avatar, submit: edit,
    onChange(value) {
      if (state.avatar.startsWith("data:")) imageCache.delete(state.avatar);
      state.avatar = value;
      schedulePreview();
    }
  });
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
    modes.hidden = editing;
    edit.textContent = editing ? "保存" : "改昵称头像";
    find("#poster-custom").hidden = !editing;
    find("#poster-share").hidden = editing;
    schedulePreview();
  });
  if (/MicroMessenger/i.test(navigator.userAgent)) {
    save.setAttribute("aria-controls", help.id);
    save.setAttribute("aria-expanded", "false");
    save.addEventListener("click", event => {
      event.preventDefault();
      help.hidden = !help.hidden;
      save.setAttribute("aria-expanded", String(!help.hidden));
    });
  }
  retry.addEventListener("click", () => schedulePreview());
  schedulePreview(true);
  return {
    back() {
      if (!editing) return false;
      if (edit.disabled) return true;
      ++version;
      cancelAnimationFrame(nextFrame);
      meter.stop();
      editing = false;
      modes.hidden = false;
      edit.textContent = "改昵称头像";
      message.textContent = "";
      nicknameInput.value = state.nickname = profile.name;
      state.avatar = profile.avatar || "initial";
      resetPicker(state.avatar);
      find("#poster-custom").hidden = canvas.hidden = true;
      output.hidden = share.hidden = false;
      return true;
    }
  };
}
