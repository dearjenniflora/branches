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

  // Measure from the spine toward the lifting corner. The sheet and its
  // reverse share a moving crease, reflected about x + slope * y = top.
  async function flip(old, fresh, backwards) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches ||
        !CSS.supports("clip-path", "polygon(0 0,100% 0,0 100%)")) return;
    const single = pageCount === 1;
    const closing = fresh[0].classList.contains("book-cover");
    const cover = closing || index === -1;
    const direction = backwards && !cover ? -1 : 1;
    const front = cover ? (closing ? fresh : old)[0] : old[direction === 1 ? pageCount - 1 : 0];
    const under = closing ? old : fresh;
    const base = under[direction === 1 ? pageCount - 1 : 0];
    const back = single ? document.createElement("div") : under[direction === 1 ? 0 : 1];
    const layer = document.createElement("div");
    layer.className = "fold-layer";
    if (single) {
      // A blank reverse keeps the next letter private until the sheet lands.
      back.className = "book-face book-paper single-page";
      back.setAttribute("aria-hidden", "true");
      leaves.append(layer);
    } else {
      back.before(layer);
    }
    layer.append(back);
    const width = base.offsetWidth, height = base.offsetHeight;
    const startWidth = front.offsetWidth, left = front.offsetLeft;
    const spine = base.offsetLeft + (direction < 0 ? width : 0);
    const origin = back.offsetLeft + (direction > 0 ? width : 0);
    const duration = cover ? 1040 : single ? 880 : 960;
    front.classList.add("lifting");
    back.style.transformOrigin = direction > 0 ? "right top" : "left top";

    function paint(p) {
      const slide = Math.min(1, p * 1.35);
      const hinge = cover ? left + (spine - left) * slide : spine;
      const w = startWidth + (width - startWidth) * slide;
      const bottom = (1 - p) * w;
      const slope = .68 * (w / height) * (1 - p) ** 2;
      const top = bottom + slope * height;
      const angle = Math.atan(slope);
      const distance = top * Math.cos(angle);
      const lift = Math.sin(Math.PI * p);
      const dx = direction * 2 * distance * Math.cos(angle);
      const dy = 2 * distance * Math.sin(angle);
      if (cover) {
        front.style.transform = `translateX(${hinge - left}px) scaleX(${w / startWidth})`;
        base.style.transform = `translateX(${hinge - spine}px) scaleX(${w / width})`;
      }
      back.style.transform = `translate(${hinge - origin + dx}px,${dy}px) rotate(${direction * 2 * angle}rad) scaleX(${w / width})`;

      // Curve both cut edges around the fold. A slight overlap hides subpixel
      // gaps on high-density screens. The page text itself stays in the DOM.
      const anchor = direction > 0 ? "0%" : "100%";
      const face = [anchor + " 0"], reverse = [anchor + " 0"];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const x = top - slope * height * t;
        const bow = 4 * t * (1 - t) * lift * w * .033;
        const u = (x + bow + .5) / w;
        const v = 1 - (x - bow) / w;
        face.push(`${100 * (direction > 0 ? u : 1 - u)}% ${100 * t}%`);
        reverse.push(`${100 * (direction > 0 ? v : 1 - v)}% ${100 * t}%`);
      }
      face.push(anchor + " 100%");
      reverse.push(anchor + " 100%");
      front.style.clipPath = "polygon(" + face.join(",") + ")";
      back.style.clipPath = "polygon(" + reverse.join(",") + ")";
      back.style.setProperty("--fold-angle", direction * (angle - Math.PI / 2) + "rad");
      back.style.setProperty("--fold-line", distance + "px");
      layer.style.setProperty("--lift", lift);
    }

    try {
      await new Promise((resolve, reject) => {
        const start = performance.now();
        function frame(now) {
          if (!layer.isConnected || root.closest("[hidden]")) return resolve();
          const t = Math.max(0, Math.min(1, (now - start) / duration));
          const progress = t * t * (3 - 2 * t);
          try { paint(closing ? 1 - progress : progress); }
          catch (error) { reject(error); return; }
          if (t < 1) requestAnimationFrame(frame);
          else resolve();
        }
        frame(start);
      });
    } finally {
      front.classList.remove("lifting");
      for (const el of [front, back, base]) el.removeAttribute("style");
      if (single) layer.remove();
      else layer.replaceWith(back);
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
