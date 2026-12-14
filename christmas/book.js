const dates = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "long", day: "numeric"
});

export function mountBook(root, tree, load, attachPhoto, toPoster, updateCount, receivedAt) {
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
  }
  if (compact.addEventListener) compact.addEventListener("change", syncLayout);
  else compact.addListener(syncLayout);

  async function flipSingle(front, base, reverse) {
    const opening = front.classList.contains("book-cover");
    const options = {
      duration: opening ? 950 : 820, easing: "cubic-bezier(.42,.02,.27,1)",
      direction: reverse ? "reverse" : "normal", fill: "both"
    };
    const offset = front.offsetLeft - base.offsetLeft;
    front.classList.add("flipping");
    const motions = [
      front.animate([
        { transform: "translateX(0) rotateY(0deg) skewY(0deg)" },
        { transform: `translateX(${-offset * .18}px) rotateY(-13deg) skewY(-.8deg)`, offset: .19 },
        { transform: `translateX(${-offset * .56}px) rotateY(-42deg) skewY(-2.2deg)`, offset: .48 },
        { transform: `translateX(${-offset * .88}px) rotateY(-74deg) skewY(-1.6deg)`, offset: .77 },
        { transform: `translateX(${-offset}px) rotateY(-91deg) skewY(0deg)` }
      ], options),
      base.animate([
        { transform: "translateX(" + offset + "px) scaleX(" + front.offsetWidth / base.offsetWidth + ")", filter: "brightness(.85)" },
        { transform: "none", filter: "brightness(1)" }
      ], options)
    ];
    try { await finishMotions(motions); }
    finally { front.classList.remove("flipping"); }
  }

  async function finishMotions(motions) {
    try {
      await Promise.all(motions.map(m => m.finished || new Promise(done => { m.onfinish = m.oncancel = done; })));
    } finally {
      motions.forEach(m => m.cancel());
    }
  }

  // Turn the front and back of one leaf about the same spine. The two
  // stationary pages stay readable underneath it. Reverse the motion on return.
  async function flip(earlier, later, reverse) {
    if (!leaves.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (pageCount === 1) return flipSingle(earlier[0], later[0], reverse);
    const opening = earlier.length === 1;
    const front = opening ? earlier[0] : earlier[1];
    const [back, base] = later;
    const duration = opening ? 1060 : 940;
    const motions = [];
    function play(element, frames) {
      motions.push(element.animate(frames, {
        duration, easing: "cubic-bezier(.42,.02,.38,1)", fill: "both",
        direction: reverse ? "reverse" : "normal"
      }));
    }
    front.classList.add("flipping");
    back.classList.add("flipping");
    if (opening) {
      const scale = front.offsetWidth / base.offsetWidth;
      play(base, [
        { transform: "translateX(" + (-front.offsetWidth / 2) + "px) scaleX(" + scale + ")", filter: "brightness(.85)" },
        { transform: "translateX(0) scaleX(1)", filter: "brightness(1)", offset: .65 },
        { transform: "none", filter: "brightness(1)" }
      ]);
    }
    // The same edge reaches the spine at the midpoint on both sides.
    const hinge = opening ? "translateX(50%) " : "";
    play(front, [
      { transform: "translateX(0) rotateY(0deg) skewY(0deg)" },
      { transform: (opening ? "translateX(21%) " : "") + "rotateY(-36deg) skewY(-1.6deg)", offset: .22 },
      { transform: hinge + "rotateY(-90deg) skewY(-2.8deg)", offset: .5 },
      { transform: hinge + "rotateY(-96deg)", offset: 1 }
    ]);
    play(back, [
      { transform: "rotateY(96deg)" },
      { transform: "rotateY(90deg) skewY(2.8deg)", offset: .5 },
      { transform: "rotateY(31deg) skewY(1.6deg)", offset: .8 },
      { transform: "rotateY(0deg) skewY(0deg)" }
    ]);
    if (!opening) {
      play(earlier[0], [{filter:"brightness(1)"}, {filter:"brightness(.93)"}, {filter:"brightness(.85)"}]);
      play(base, [{filter:"brightness(.85)"}, {filter:"brightness(.95)"}, {filter:"brightness(1)"}]);
    }
    try {
      await finishMotions(motions);
    } finally {
      front.classList.remove("flipping");
      back.classList.remove("flipping");
    }
  }

  async function turn(to) {
    if (busy || to === index || to < -1) return;
    const token = run;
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
      binding.classList.toggle("spread", to >= 0);
      binding.classList.add("turning");
      sparks.classList.toggle("lit", opening);
      try {
        await flip(reverse ? fresh : old, reverse ? old : fresh, reverse);
      } catch {
        // Browsers without the full animation API still show the new pages.
      }
      if (run !== token) return;
      old.forEach(face => face.remove());
      fresh.forEach(face => face.classList.remove("arriving"));
      index = to;
      bookmark = Math.max(0, to);
      binding.classList.remove("turning");
      if (!root.closest("[hidden]")) fresh[0].focus({ preventScroll: true });
    } catch {
      if (run === token) note.textContent = "暂时取不到祝福，请再试一次。";
    } finally {
      if (run === token) { busy = false; syncLayout(); controls(); }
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
    const token = ++run;
    busy = false;
    index = -1;
    syncLayout();
    binding.classList.remove("turning", "spread");
    sparks.classList.remove("lit");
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
