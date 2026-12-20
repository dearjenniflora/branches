const dates = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "long", day: "numeric"
});

export function mountBook(root, tree, load, attachPhoto, toPoster, mailbox, makePoster, replyTo) {
  root.innerHTML = `
    <div class="binding">
      <div class="leaves"></div>
      <div class="book-sparks" aria-hidden="true"></div>
    </div>
    <nav class="turn-controls" aria-label="祝福册翻页">
      <button type="button" class="plain" data-prev>‹ 上一页</button>
      <span role="status" class="folio"></span>
      <button type="button" class="plain" data-next>下一页 ›</button>
    </nav>
    <p role="status" class="book-note"></p>`;
  const binding = root.querySelector(".binding");
  const leaves = root.querySelector(".leaves");
  const sparks = root.querySelector(".book-sparks");
  for (let i = 0; i < 10; i++) {
    const star = document.createElement("i");
    star.textContent = "✦";
    star.style.setProperty("--flight", (i * 10 - 45) + "deg");
    star.style.setProperty("--delay", (i * 83 % 270) + "ms");
    sparks.append(star);
  }
  const prev = root.querySelector("[data-prev]");
  const next = root.querySelector("[data-next]");
  const folio = root.querySelector(".folio");
  const note = root.querySelector(".book-note");
  const close = document.querySelector("#close-book");
  const compact = matchMedia("(max-width: 700px), (pointer: coarse) and (max-height: 540px)");
  let pageCount = compact.matches ? 1 : 2;
  let bookmark = 0;
  binding.classList.toggle("single", pageCount === 1);
  let index = -1, busy = false, run = 0;
  let cards = tree.messages.slice(), cursor = tree.nextBefore;
  let readTimer;
  function scheduleReading() {
    clearTimeout(readTimer);
    if (busy || index < 0 || document.hidden || root.closest("[hidden]")) return;
    const visible = [...leaves.querySelectorAll(".unread")];
    if (!visible.length) return;
    readTimer = setTimeout(() => {
      if (busy || document.hidden || root.closest("[hidden]")) return;
      const ids = [];
      for (const page of visible) {
        if (!leaves.contains(page)) continue;
        ids.push(Number(page.dataset.letter));
        page.classList.remove("unread");
      }
      if (ids.length) mailbox.markRead(ids);
    }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 500 : 1350);
  }
  document.addEventListener("visibilitychange", scheduleReading);
  function updateCover() {
    const line = leaves.querySelector(".book-cover .imprint:last-child");
    const unread = mailbox.unreadLabel();
    if (line) line.textContent = "✦　" + (unread || "枝 间") + "　✦";
  }
  function cover() {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "book-face book-cover";
    el.setAttribute("aria-label", "翻开圣诞祝福册");
    el.innerHTML = `
      <span class="gilt">
        <span class="imprint">CHRISTMAS LETTERS</span>
        <span class="album-title">圣诞祝福册</span>
        <img src="./assets/book-wreath.svg" alt="" draggable="false">
        <span class="dedication"></span>
        <span class="imprint">✦　枝 间　✦</span>
      </span>`;
    el.querySelector(".dedication").textContent = "致  " + tree.name;
    el.addEventListener("click", () => turn(0));
    return el;
  }

  function paper(position, side) {
    const message = cards[position];
    const page = document.createElement("article");
    page.className = "book-face book-paper " + side;
    page.tabIndex = -1;
    if (!message && side === "right") {
      page.classList.add("endpaper");
      page.innerHTML = `<img src="./assets/book-wreath.svg" alt="" draggable="false">
        <p>愿你所愿，<br>皆有星光。</p><small>Merry Christmas</small>`;
      return page;
    }
    page.innerHTML = `
      <header><span aria-hidden="true">✧　❄　✧</span><time></time></header>
      <div class="book-writing" tabindex="0"><p></p></div>
      <footer><span class="sender"></span><i aria-hidden="true">✦</i></footer>`;
    const writing = page.querySelector(".book-writing");
    const body = writing.querySelector("p");
    if (message) {
      page.setAttribute("aria-label", "第 " + (position + 1) + " 页");
      page.dataset.letter = message.id;
      const poster = document.createElement("button");
      poster.type = "button";
      poster.textContent = "✧  生成祝福海报  ✧";
      poster.style.cssText = "margin:auto;border:1px solid #ab855b99;color:#83392d;background:#fff7e56b;padding:4px 12px;min-height:34px;border-radius:20px;font:500 14px/1.4 serif";
      poster.onclick = async () => {
        if (busy || poster.disabled) return;
        poster.disabled = true;
        poster.textContent = "正在准备…";
        try { await makePoster(message, poster); }
        catch { note.textContent = "海报加载失败，请重试。"; }
        finally { poster.disabled = false; poster.textContent = "✧  生成祝福海报  ✧"; }
      };
      const actions = page.querySelector("header span");
      actions.removeAttribute("aria-hidden");
      actions.style.cssText = "display:flex;gap:6px;align-items:center;justify-content:center;flex-wrap:wrap";
      if (message.poster_ok === 1) actions.replaceChildren(poster);
      else {
        const privateNote = document.createElement("small");
        privateNote.textContent = "仅供私藏";
        privateNote.style.cssText = "font:13px serif;color:#725437";
        actions.replaceChildren(privateNote);
      }
      if (message.can_reply) {
        const reply = document.createElement("button");
        reply.type = "button";
        reply.textContent = message.replied ? "已回信" : "写回信";
        reply.style.cssText = "background:#245240;border:0;border-radius:22px;color:#fff2d8;font:500 14px serif;min-height:34px;padding:4px 11px";
        poster.style.margin = "0";
        poster.style.paddingInline = "7px";
        reply.onclick = () => { if (!busy) replyTo(message,reply); };
        actions.prepend(reply);
      }
      page.classList.toggle("unread", mailbox.isUnread(message.id));
      body.textContent = message.body;
      page.classList.toggle("short", message.body.length <= 12);
      if (message.created_at) page.querySelector("time").textContent = dates.format(new Date(message.created_at));
      page.querySelector(".sender").textContent = "—— " + message.author;
      if (message.has_photo) attachPhoto(writing, message, body);
      if (message.eve_card) {
        const button = document.createElement("button");
        button.className = "plain view-photo";
        page.classList.add("eve-letter");
        button.textContent = "随信明信片 ✦";
        button.onclick = async () => {
          button.disabled = true;
          try { (await import("./eve.js?v=2")).attachment(message); }
          catch { button.textContent = "附件加载失败，点此重试"; }
          finally { button.disabled = false; }
        };
        page.querySelector("footer").prepend(button);
      }
    } else {
      page.classList.add("blank");
      body.textContent = "第一页，留给第一份祝福。";
      const button = document.createElement("button");
      button.className = "plain";
      button.textContent = "生成海报，邀请朋友留言";
      button.addEventListener("click", toPoster);
      writing.append(button);
    }
    return page;
  }

  function faces(at) {
    if (at < 0) return [cover()];
    if (pageCount === 1) return [paper(at, "single-page")];
    return [paper(at, "left"), paper(at + 1, "right")];
  }

  function controls() {
    const shut = index < 0;
    const end = index + pageCount >= cards.length && !cursor;
    prev.hidden = close.hidden = shut;
    prev.textContent = index === 0 ? "‹ 封面" : "‹ 上一页";
    next.textContent = shut ? "轻触翻开  ›" : end ? "合上书" : "下一页 ›";
    folio.hidden = shut;
    const range = pageCount === 2 && index + 2 <= cards.length ? (index + 1) + "–" + (index + 2) : index + 1;
    folio.textContent = cards.length ? range + " / " + cards.length + (cursor ? "+" : "") : "等待来信";
    for (const button of [prev, next, close]) button.disabled = busy;
    root.setAttribute("aria-busy", String(busy));
  }

  // Remember which side the reader interacted with when a spread folds down.
  function rememberPage(event) {
    const page = event.target.closest(".book-paper:not(.endpaper)");
    if (!busy && page && index >= 0) bookmark = index + Number(page.classList.contains("right"));
  }
  leaves.addEventListener("pointerdown", rememberPage);
  leaves.addEventListener("focusin", rememberPage);
  function syncLayout() {
    const count = compact.matches ? 1 : 2;
    if (busy || count === pageCount) return;
    pageCount = count;
    binding.classList.toggle("single", count === 1);
    if (index < 0) return;
    const current = leaves.children[bookmark - index];
    index = Math.floor(bookmark / count) * count;
    // Keep the current node so photo controls and long messages stay in place.
    if (count === 1) {
      current.classList.remove("left", "right");
      current.classList.add("single-page");
      for (const page of Array.from(leaves.children)) if (page !== current) page.remove();
    } else {
      current.classList.remove("single-page");
      if (bookmark === index) {
        current.classList.add("left");
        leaves.append(paper(index + 1, "right"));
      } else {
        current.classList.add("right");
        leaves.prepend(paper(index, "left"));
      }
    }
    controls();
    scheduleReading();
  }
  if (compact.addEventListener) compact.addEventListener("change", syncLayout);
  else compact.addListener(syncLayout);

  // The board stays rigid. On a spread the left page is its inside lining.
  function swingCover(board, pages, play) {
    const base = pages[pages.length - 1];
    const single = pages.length === 1;
    const shift = base.offsetLeft - board.offsetLeft;
    const scale = board.offsetWidth / base.offsetWidth;
    board.classList.add("lifting");
    play(board, [
      { transform: "translateX(0px) rotateY(0deg)" },
      { transform: `translateX(${shift}px) rotateY(${single ? -100 : -180}deg)` }
    ]);
    play(base, [
      { transform: `translateX(${-shift}px) scaleX(${scale})`, opacity: 0 },
      { opacity: 1, offset: .16 },
      { transform: "translateX(0px) scaleX(1)", opacity: 1 }
    ]);
    if (!single) {
      play(pages[0], [
        { transform: `translateX(${-shift}px) rotateY(180deg) scaleX(${scale})` },
        { transform: "translateX(0px) rotateY(0deg) scaleX(1)" }
      ]);
    }
  }

  // Both sides of a leaf follow the same moving crease. Compute the paths
  // once, so the browser can interpolate them on the same animation timeline.
  function curlPaper(old, fresh, backwards, play, temporary) {
    const single = old.length === 1;
    const direction = backwards ? -1 : 1;
    const front = old[backwards ? 0 : old.length - 1];
    const width = front.offsetWidth, height = front.offsetHeight;
    let back = fresh[backwards ? fresh.length - 1 : 0];
    if (single) {
      const layer = document.createElement("div");
      layer.className = "fold-layer";
      layer.setAttribute("aria-hidden", "true");
      back = document.createElement("div");
      back.className = "book-face book-paper single-page";
      layer.append(back);
      leaves.append(layer);
      temporary.push(layer);
    }
    front.classList.add("lifting");
    back.classList.add("fold-back");
    const light = document.createElement("div");
    light.className = "fold-light";
    back.append(light);
    temporary.push(light);

    const origin = backwards ? "left center" : "right center";
    const anchor = backwards ? "100%" : "0%";
    const frontFrames = [], backFrames = [], lightFrames = [];
    for (let step = 0; step <= 32; step++) {
      const rest = 1 - step / 32;
      const bottom = rest * width;
      const top = bottom + .68 * width * rest ** 2;
      const angle = Math.atan((top - bottom) / height);
      const distance = top * Math.cos(angle);
      const lift = Math.sin(Math.PI * rest);
      const dx = direction * (2 * distance * Math.cos(angle) - (single ? width : 0));
      const dy = 2 * distance * Math.sin(angle);
      const face = [anchor + " 0"], reverse = [anchor + " 0"];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const x = (top + (bottom - top) * t) / width;
        const bow = 4 * t * (1 - t) * lift * .033;
        const u = Math.min(1, x + bow + lift / width);
        const v = Math.max(0, 1 - x + bow);
        face.push(`${100 * (backwards ? 1 - u : u)}% ${100 * t}%`);
        reverse.push(`${100 * (backwards ? 1 - v : v)}% ${100 * t}%`);
      }
      face.push(anchor + " 100%");
      reverse.push(anchor + " 100%");
      frontFrames.push({ clipPath: "polygon(" + face.join(",") + ")" });
      backFrames.push({
        transformOrigin: origin,
        transform: `translate(${dx}px,${dy}px) rotate(${direction * 2 * angle}rad)`,
        clipPath: "polygon(" + reverse.join(",") + ")"
      });
      const middle = (top + bottom) / 2;
      lightFrames.push({
        transform: `translateX(${backwards ? middle : width - middle}px) rotate(${direction * -angle}rad) scaleX(${-direction})`,
        opacity: lift
      });
    }
    play(front, frontFrames);
    play(back, backFrames);
    play(light, lightFrames);
  }

  async function flip(old, fresh, backwards) {
    if (!leaves.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const closing = fresh[0].classList.contains("book-cover");
    const hardCover = closing || index === -1;
    const motions = [], temporary = [];
    const options = {
      duration: !hardCover && pageCount === 1 ? 880 : 960,
      easing: "cubic-bezier(.42,0,.36,1)",
      direction: closing ? "reverse" : "normal",
      fill: "both"
    };
    const play = (element, frames) => motions.push(element.animate(frames, options));
    try {
      if (hardCover) swingCover(closing ? fresh[0] : old[0], closing ? old : fresh, play);
      else curlPaper(old, fresh, backwards, play, temporary);
      await Promise.all(motions.map(m => m.finished || new Promise(done => { m.onfinish = m.oncancel = done; })));
    } finally {
      motions.forEach(m => m.cancel());
      temporary.forEach(node => node.remove());
      for (const page of [...old, ...fresh]) page.classList.remove("lifting", "fold-back");
    }
  }

  async function turn(to) {
    if (busy || to === index || to < -1) return;
    const token = run;
    clearTimeout(readTimer);
    busy = true;
    note.textContent = "";
    controls();
    try {
      // A server batch can end between the two pages of a spread.
      while (to >= 0 && to + pageCount > cards.length && cursor) {
        note.textContent = "正在取下一封祝福…";
        const page = await load(cursor);
        if (run !== token) return;
        if (page.nextBefore === cursor) throw new Error("重复的翻页位置");
        mailbox.observe(page);
        cards.push(...page.messages);
        cursor = page.nextBefore;
        note.textContent = "";
      }
      if (to >= cards.length && index >= 0) to = -1;
      const old = Array.from(leaves.children);
      const fresh = faces(to);
      const reverse = to < index;
      const opening = index === -1;
      old.forEach(face => face.setAttribute("aria-hidden", "true"));
      fresh.forEach(face => face.classList.add("arriving"));
      leaves.append(...fresh);
      binding.classList.add("turning");
      sparks.classList.toggle("lit", opening);
      try {
        await flip(old, fresh, reverse);
      } catch {
        // If a browser cannot animate the fold, show the new pages immediately.
      }
      if (run !== token) return;
      old.forEach(face => face.remove());
      fresh.forEach(face => face.classList.remove("arriving"));
      index = to;
      bookmark = Math.max(0, to);
      binding.classList.remove("turning");
      if (index < 0) updateCover();
      if (!root.closest("[hidden]")) fresh[0].focus({ preventScroll: true });
    } catch {
      if (run === token) note.textContent = "暂时取不到祝福，请再试一次。";
    } finally {
      if (run === token) { busy = false; syncLayout(); controls(); scheduleReading(); }
    }
  }

  function step(direction) {
    if (index < 0) {
      if (direction > 0) turn(0);
    } else {
      turn(Math.max(-1, index + direction * pageCount));
    }
  }
  prev.onclick = () => step(-1);
  next.onclick = () => step(1);
  close.onclick = () => turn(-1);
  root.addEventListener("keydown", event => {
    if (!["ArrowRight", "ArrowLeft"].includes(event.key)) return;
    event.preventDefault();
    step(event.key === "ArrowRight" ? 1 : -1);
  });
  let start;
  leaves.addEventListener("touchstart", e => {
    start = e.touches.length === 1 ? e.touches[0] : null;
  }, {passive:true});
  leaves.addEventListener("touchend", e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.6)) step(dx < 0 ? 1 : -1);
    start = null;
  }, {passive:true});

  return async function showCover() {
    clearTimeout(readTimer);
    const token = ++run;
    busy = false;
    index = -1;
    syncLayout();
    binding.classList.remove("turning");
    sparks.classList.remove("lit");
    leaves.replaceChildren(cover());
    note.textContent = "";
    controls();
    function setLetters(page) {
      cards = page.messages.slice();
      // Keep the server cursor and the ordering of ordinary letters intact.
      const special = cards.findIndex(m => m.eve_card);
      if (special === 0 && cards.length > 1) {
        cards.splice(Math.min(2, cards.length - 1), 0, cards.shift());
      }
      cursor = page.nextBefore;
      updateCover();
    }
    setLetters(mailbox.current());
    try {
      const page = await mailbox.refresh();
      if (run === token && !busy && index === -1) setLetters(page);
    } catch {
      if (run === token && index === -1) note.textContent = "暂时无法更新，已保留上次的祝福。";
    }
  };
}
