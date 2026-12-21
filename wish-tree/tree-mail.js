import { voicePlayer, pauseVoice } from "../christmas/listen.js?v=1";
import { api, mailbox, savedTrees } from "./letters.js?v=2";

// Only a private tree session uses this module. No attachments go into gift data.
export function mountMail({ examples, toast, senderName, present, paint, spread }) {
  const el = id => document.getElementById(id);
  const viewer = el("lightbox"), toggle = el("show-photos"), image = viewer.querySelector("img");
  const host = window.frameElement?.postal;
  const limited = !!el("unlock");
  const demo = new URLSearchParams(location.search).has("demo");
  const requested = host?.id || (location.hash.startsWith("#mail=") && location.hash.slice(6));
  const trees = demo ? [] : savedTrees();
  const source = requested ? trees.find(([id]) => id === requested) : trees.length === 1 && trees[0];
  const [id, tree] = source || [];
  const mark = id && mailbox(id);
  const path = "trees/" + id + "/";
  const auth = {key: tree?.key};
  const batch = limited ? 3 : 12;
  let latest, rows = [], next, history = [], photos = false, busy = false, firstId;
  let generation = 0, reading = 0, photoURL, showingExamples = false;
  const blobs = new Map();
  const poster = document.createElement("button");
  poster.type = "button";
  poster.hidden = true;
  poster.textContent = "生成祝福海报";
  const count = viewer.querySelector(".row span");
  const center = document.createElement("div");
  center.style.cssText = "display:grid;justify-items:center;gap:2px;font-size:12px";
  count.replaceWith(center);
  const reply = document.createElement("button");
  reply.type = "button";
  reply.hidden = true;
  reply.style.cssText = "width:auto;height:36px;padding:0 10px;font:600 14px serif;color:#fff1ce;background:#214839;border:0";
  poster.style.cssText = "width:auto;height:36px;font:500 13px serif;color:#83392d;background:#fff5df;border:1px solid #ab855b99;padding:0 8px";
  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:5px";
  actions.append(reply,poster);
  center.append(actions,count);
  let currentLetter;
  reply.onclick = async () => {
    const entry = currentLetter;
    if (!entry || showingExamples || !id || reply.disabled) return;
    reply.disabled = true;
    try {
      const {writeReply} = await import("../christmas/replies.js?v=5");
      if (viewer.open && currentLetter === entry) writeReply(id,tree.key,entry,reply);
    } catch { el("photoState").textContent = "暂时无法打开信纸，请重试。"; }
    finally { reply.disabled = false; }
  };
  poster.onclick = async () => {
    const entry = currentLetter;
    if (!entry || showingExamples || !id || poster.disabled) return;
    poster.disabled = true;
    poster.textContent = "正在准备…";
    try {
      const {openBlessingPoster} = await import("../christmas/blessing-poster.js?v=6");
      if (viewer.open && entry === currentLetter) openBlessingPoster(entry, id, () => attachment(entry));
    } catch {
      if (viewer.open) el("photoState").textContent = "海报加载失败，请重试。";
    } finally { poster.textContent = "生成祝福海报"; poster.disabled = false; }
  };
  function hint(open = spread()) {
    el("hint").textContent = photos ? "点照片读信　·　再点显示照片切回信封" :
      showingExamples ? "轻点示例信封　·　左右拖动环绕" :
      !rows.length ? "静候第一封来信　·　轻点散开星光" :
      open ? "金点标记未读　·　点信封拆信　·　点空白聚拢" : "金点未读　·　轻点散开　·　点信封拆信";
  }
  function attachment(row) {
    if (!blobs.has(row.id)) {
      const task = api(path + "photo?message=" + row.id, {...auth, photo:true})
        .catch(error => { if (blobs.get(row.id) === task) blobs.delete(row.id); throw error; });
      blobs.set(row.id, task);
    }
    return blobs.get(row.id);
  }
  // Decode at most two images at once. Only the small canvas survives each decode.
  async function decorate(cards, ticket) {
    let cursor = 0, failed = false;
    async function worker() {
      while (ticket === generation && cursor < cards.length) {
        const i = cursor++, row = rows[i], card = cards[i];
        let url;
        try {
          const blob = await attachment(row);
          if (ticket !== generation) return;
          const img = new Image();
          url = img.src = URL.createObjectURL(blob);
          await img.decode();
          if (ticket !== generation) return;
          const thumb = document.createElement("canvas");
          thumb.width = 336; thumb.height = 362;
          const ctx = thumb.getContext("2d"), size = Math.min(img.width, img.height);
          ctx.fillStyle = "#fff5dc"; ctx.shadowColor = "#000b"; ctx.shadowBlur = 14;
          ctx.fillRect(28,24,280,308); ctx.shadowBlur = 0;
          ctx.drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,41,37,254,254);
          ctx.fillStyle = "#68432a"; ctx.textAlign = "center"; ctx.font = '22px "Songti SC",serif';
          ctx.fillText(senderName(row.author),168,319,240);
          card.thumb = thumb;
          card.stamp = null;
        } catch { failed = true; }
        finally { if (url) URL.revokeObjectURL(url); }
      }
    }
    await Promise.all([worker(), worker()]);
    if (failed && ticket === generation) toast("部分照片还没取到，点信封可以重试。");
  }
  // Keep the receipt marker on this device, separate from the anonymous number.
  const flagsKey = "branches.christmas.mail." + id;
  let envelopes = [];
  function updateSeals() {
    let read;
    try { read = new Map(JSON.parse(localStorage.getItem(flagsKey))?.entries); }
    catch { return; }
    for (const {card, number, plain, sealed} of envelopes) {
      if (card.stamp) card.stamp = read.get(number) ? plain : sealed;
    }
  }
  window.addEventListener("storage", e => { if (e.key === flagsKey) updateSeals(); });
  function display(page, asPhotos, cursors = []) {
    const ticket = ++generation;
    history = cursors;
    photos = asPhotos;
    showingExamples = !id && !requested;
    rows = showingExamples ? examples : page.messages.slice(0, batch);
    next = page.messages.length > batch ? rows.at(-1).id : page.nextBefore;
    el("more-mail").hidden = !(limited && latest && (latest.messages.length > batch || latest.nextBefore));
    el("letter").classList.toggle("demo", showingExamples);
    toggle.setAttribute("aria-pressed", String(photos));
    toggle.disabled = false;
    for (const key of blobs.keys()) if (!rows.some(row => row.id === key)) blobs.delete(key);
    const cards = paint(rows);
    envelopes = showingExamples || asPhotos ? [] : cards.map((card,i) => {
      const plain = card.stamp, sealed = document.createElement("canvas");
      sealed.width = plain.width;
      sealed.height = plain.height;
      const ctx = sealed.getContext("2d");
      ctx.drawImage(plain,0,0);
      ctx.fillStyle = "#ffe48a";
      ctx.strokeStyle = "#83231e";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(plain.width - 32, 30, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return {card,number:rows[i].id,plain,sealed};
    });
    updateSeals();
    if (photos) decorate(cards, ticket);
    hint();
  }
  async function selection(page) {
    if (limited || !page.nextBefore) {
      return {messages:page.messages.slice(0,limited ? batch : undefined).filter(row => row.has_photo)};
    }
    return api(path + "owner?photos=1", auth);
  }
  async function sync() {
    if (busy || !id || viewer.open || document.hidden || window.postalPaused) return;
    if (!savedTrees().some(([n,t]) => n === id && t.key === tree.key)) {
      location.reload();
      return;
    }
    busy = true;
    try {
      const page = host?.refresh ? await host.refresh() :
        await api(path + "owner" + (latest ? "?since=" + firstId : ""), auth);
      if (page.unchanged || viewer.open) return;
      const head = page.messages[0]?.id || 0;
      if (head === firstId) return;
      const visible = photos ? await selection(page) : page;
      if (viewer.open) return;
      const arrived = !!latest && head > firstId;
      latest = page;
      firstId = head;
      display(visible.messages.length ? visible : page, photos && !!visible.messages.length);
      if (arrived) toast("✦ 有新来信，已挂上圣诞树");
    } catch (error) {
      if (!latest) el("hint").textContent = "暂时取不到来信，稍后自动重试";
      if ([401,403,404].includes(error.status)) {
        latest = firstId = undefined;
        display({messages:[]}, false);
        el("hint").textContent = "请回到邮局重新打开自己的树";
      }
    } finally { busy = false; }
  }
  toggle.onclick = async () => {
    if (!latest) return toast("在自己的圣诞树上，可以查看朋友寄来的照片。");
    if (busy) return toast("正在取信，稍等一下再试。");
    if (photos) return display(latest, false);
    toggle.disabled = busy = true;
    try {
      const page = await selection(latest);
      if (viewer.open) return;
      if (!page.messages.length) {
        toast(limited && !el("more-mail").hidden ? "最新三封信里还没有照片，可到祝福册查看全部来信。" : "还没有收到照片，等朋友随信寄来吧。");
        return;
      }
      display(page,true);
    } catch { toast("暂时取不到照片，请稍后再试。"); }
    finally { toggle.disabled = busy = false; }
  };
  let voice;
  function clear() {
    pauseVoice();
    voice?.remove();
    ++reading;
    image.hidden = true;
    image.removeAttribute("src");
    if (photoURL) URL.revokeObjectURL(photoURL);
    photoURL = null;
    el("photoState").textContent = "";
  }
  async function read(i) {
    if (!rows.length) return toast("还没有来信，邀请朋友给你写一封吧。");
    if ((i >= rows.length && next) || (i < 0 && history.length)) {
      if (limited) return el("more-mail").click();
      if (busy) return;
      busy = true;
      const forward = i >= rows.length;
      const stack = forward ? [...history,next] : history.slice(0,-1);
      const ticket = reading;
      try {
        const cursor = stack.at(-1);
        const page = cursor ? await api(path + "owner?before=" + cursor + (photos ? "&photos=1" : ""), auth) :
          photos ? await selection(latest) : latest;
        if (ticket !== reading || !page.messages.length) return;
        display(page,photos,stack);
        i = forward ? 0 : rows.length-1;
      } catch { toast("暂时取不到下一页来信。"); return; }
      finally { busy = false; }
    }
    clear();
    const token = reading;
    i = (i + rows.length) % rows.length;
    const row = rows[i];
    currentLetter = row;
    poster.hidden = showingExamples || !id;
    reply.hidden = showingExamples || !id || (!!row.eve_card && !row.can_reply);
    reply.textContent = row.replied ? "已回信" : "写回信";
    if (mark) mark(row);
    updateSeals();
    el("letter").hidden = false;
    el("words").textContent = row.photo_only && row.has_photo ? "" : row.body;
    el("byline").textContent = "—— " + senderName(row.author);
    viewer.querySelector(".row span").textContent = (history.length*batch+i+1) + " / " + (history.length*batch+rows.length) + (next && !limited ? "+" : "");
    present(i,row.author);
    viewer.scrollTop = el("letter").scrollTop = 0;
    if (row.has_voice && id && !showingExamples) {
      voice = voicePlayer(() => api(path+"voice?message="+row.id,{...auth,photo:true}));
      el("words").before(voice);
    }
    if (!row.has_photo) return;
    el("photoState").textContent = "正在取照片…";
    try {
      const data = await attachment(row);
      if (token !== reading || !viewer.open) return;
      image.src = photoURL = URL.createObjectURL(data);
      image.hidden = false;
      el("photoState").textContent = "";
    } catch (error) { if (token === reading) el("photoState").textContent = error.message; }
  }
  viewer.addEventListener("close", clear);
  if (id) {
    sync();
    setInterval(sync, 8000);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("postal-active", sync);
    window.addEventListener("pageshow", sync);
  } else {
    display({messages:[]}, false);
    if (requested) el("hint").textContent = "请从邮局打开自己的圣诞树";
  }
  return {hint,read};
}
