const dates = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "long", day: "numeric"
});

export function mountBook(root, tree, load, attachPhoto, toPoster, updateCount, receivedAt) {
  root.innerHTML = `
    <div class="binding">
      <div class="leaves"></div>
    </div>
    <nav class="turn-controls" aria-label="祝福册翻页">
      <button type="button" class="plain" data-prev>‹ 上一页</button>
      <span role="status" class="folio"></span>
      <button type="button" class="plain" data-next>下一页 ›</button>
    </nav>
    <p role="status" class="book-note"></p>`;
  const leaves = root.querySelector(".leaves");
  const prev = root.querySelector("[data-prev]");
  const next = root.querySelector("[data-next]");
  const folio = root.querySelector(".folio");
  const note = root.querySelector(".book-note");
  const close = document.querySelector("#close-book");
  let index = -1, busy = false, run = 0;
  let cards = tree.messages.slice(), cursor = tree.nextBefore;
  let fetched = receivedAt;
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

  function paper(message) {
    const page = document.createElement("article");
    page.className = "book-face book-paper";
    page.tabIndex = -1;
    page.innerHTML = `
      <header><span aria-hidden="true">✧　❄　✧</span><time></time></header>
      <div class="book-writing" tabindex="0"><p></p></div>
      <footer><span class="sender"></span><i aria-hidden="true">✦</i></footer>`;
    const writing = page.querySelector(".book-writing");
    const body = writing.querySelector("p");
    if (message) {
      body.textContent = message.body;
      page.classList.toggle("short", message.body.length <= 12);
      if (message.created_at) page.querySelector("time").textContent = dates.format(new Date(message.created_at));
      page.querySelector(".sender").textContent = "—— " + message.author;
      if (message.has_photo) attachPhoto(writing, message, body);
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

  function controls() {
    const shut = index < 0;
    const end = index >= cards.length - 1 && !cursor;
    prev.hidden = close.hidden = shut;
    prev.textContent = index === 0 ? "‹ 封面" : "‹ 上一页";
    next.textContent = shut ? "轻触翻开  ›" : end ? "合上书" : "下一页 ›";
    folio.hidden = shut;
    folio.textContent = cards.length ? (index + 1) + " / " + cards.length + (cursor ? "+" : "") : "等待来信";
    for (const button of [prev, next, close]) button.disabled = busy;
    root.setAttribute("aria-busy", String(busy));
  }

  async function turn(to) {
    if (busy || to === index || to < -1) return;
    const token = run;
    busy = true;
    note.textContent = "";
    controls();
    try {
      if (to >= cards.length && cursor) {
        note.textContent = "正在取下一封祝福…";
        const page = await load(cursor);
        if (run !== token) return;
        cards.push(...page.messages);
        cursor = page.nextBefore;
        note.textContent = "";
      }
      if (to >= cards.length && index >= 0) to = -1;
      const old = leaves.firstElementChild;
      const fresh = to < 0 ? cover() : paper(cards[to]);
      const forward = to > index;
      const turning = forward ? old : fresh;
      leaves.append(fresh);
      index = to;
      old.setAttribute("aria-hidden", "true");
      if (turning.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        turning.classList.add("turning");
        const motion = turning.animate([
          { transform: "rotateY(0deg)", filter: "brightness(1)" },
          { transform: "rotateY(-42deg) skewY(-2deg)", filter: "brightness(.88)", offset: .45 },
          { transform: "rotateY(-98deg)", filter: "brightness(.57)" }
        ], { duration: turning.matches(".book-cover") ? 660 : 470,
          easing: "cubic-bezier(.33,.03,.24,1)", direction: forward ? "normal" : "reverse", fill: "both" });
        if (motion.finished) await motion.finished.catch(() => {});
        else await new Promise(done => { motion.onfinish = motion.oncancel = done; });
        old.remove();
        motion.cancel();
        turning.classList.remove("turning");
      } else old.remove();
      if (run === token && !root.closest("[hidden]")) fresh.focus({ preventScroll: true });
    } catch {
      note.textContent = "暂时取不到祝福，请再点一次下一页。";
    } finally {
      if (run === token) { busy = false; controls(); }
    }
  }

  prev.onclick = () => turn(index - 1);
  next.onclick = () => turn(index + 1);
  close.onclick = () => turn(-1);
  root.addEventListener("keydown", event => {
    if (!["ArrowRight", "ArrowLeft"].includes(event.key)) return;
    event.preventDefault();
    turn(index + (event.key === "ArrowRight" ? 1 : -1));
  });
  let start;
  leaves.addEventListener("touchstart", e => {
    start = e.touches.length === 1 ? e.touches[0] : null;
  }, {passive:true});
  leaves.addEventListener("touchend", e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.6)) turn(index + (dx < 0 ? 1 : -1));
    start = null;
  }, {passive:true});

  return async function showCover() {
    const token = ++run;
    busy = false;
    index = -1;
    leaves.replaceChildren(cover());
    note.textContent = "";
    controls();
    if (Date.now() - fetched < 15000) return;
    try {
      const page = await load();
      if (run !== token || busy || index !== -1) return;
      cards = page.messages.slice();
      cursor = page.nextBefore;
      updateCount(cards.length, cursor);
      fetched = Date.now();
    } catch {
      if (run === token && index === -1) note.textContent = "暂时无法更新，已保留上次的祝福。";
    }
  };
}
