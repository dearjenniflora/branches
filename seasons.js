// The original paintings share one coordinate system, including the red door.
const seasons = { spring: "春", summer: "夏", autumn: "秋", winter: "冬" };
const seasonKey = "branches.season";
let seasonChoice = "auto";
try {
  const saved = localStorage.getItem(seasonKey);
  if (Object.hasOwn(seasons, saved)) seasonChoice = saved;
} catch { /* Use the current season without storage. */ }

function seasonNow(month = new Date().getMonth()) {
  return ["winter", "spring", "summer", "autumn"][Math.floor((month + 1) / 3) % 4];
}

function currentSeason() {
  return seasonChoice === "auto" ? seasonNow() : seasonChoice;
}

function seasonScene() {
  const stars = [
    [36.6, 61.5, "teach-me-like-this"], [44.1, 70.4, "less-ai-more-me"],
    [53.6, 66.8, "friends-anon-question-box"], [56.8, 59.6, "studio-transcriber"],
    [60.7, 34.4, "audio-to-everywhere"], [90.8, 37.5, "studio-copywriter"],
    [93.5, 47.1, "studio-video"], [86.4, 64.7, "what-do-i-need-today"]
  ];
  return `<div class="grove" data-season="${currentSeason()}">
    <div class="grove-art">
      <img class="season-image" src="assets/tree/${currentSeason()}.jpg" alt="" fetchpriority="high">
      ${stars.map(([x,y,slug],i) => `<button class="tree-star" type="button"
        style="left:${x}%;top:${y}%;--delay:-${i * .71}s"
        onclick="go('branch','${slug}')"><span>${getBranch(slug).displayName}</span></button>`).join("")}
      <button type="button" class="tree-door home-discover" onclick="go('branches')"><span>全部工具 ↗</span></button>
    </div>
    <canvas class="weather" aria-hidden="true"></canvas>
  </div>`;
}

function seasonControls() {
  return `<div class="grove-controls">
    <div class="season-picker" role="group" aria-label="切换季节">
      <button type="button" data-pick="auto" title="跟随月份" aria-label="跟随月份">时令</button>
      ${Object.entries(seasons).map(([id,name]) =>
        `<button type="button" data-pick="${id}">${name}</button>`).join("")}
    </div>
    <div class="grove-actions">
      <a class="home-christmas" href="#branch/${CHRISTMAS_BRANCH}" aria-label="圣诞邮局" title="圣诞邮局">
        ${icon("M3 5h18v14H3zM3 5l9 7 9-7",17)}<span>圣诞邮局</span>
      </a>
      <button type="button" class="cicadas" hidden aria-pressed="false" aria-label="蝉鸣">
        ${icon("M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4",17)}蝉鸣
      </button>
      <button type="button" class="motion-toggle" aria-label="暂停动效">
        ${icon("M8 5v14M16 5v14",17)}${icon("M6 4v16l13-8z",17)}
      </button>
    </div>
    <span class="season-status" role="status"></span>
  </div>`;
}

// Two distant, slightly detuned insect calls. Created only on an explicit click.
function startCicadas() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) throw new Error("Web Audio unavailable");
  const context = new Audio();
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, rate * 12, rate);
  const samples = buffer.getChannelData(0);
  const tau = Math.PI * 2;
  for (const [start, length, pitch, volume] of [[.04,4.8,4050,.043],[3.5,5.7,3480,.028],[7,4.7,4120,.04]]) {
    let phase = 0;
    for (let i = 0; i < length * rate; i++) {
      const t = i / rate;
      const envelope = Math.sin(Math.PI * t / length) ** .7;
      const pulses = (.5 + .5 * Math.cos(tau * (47*t + 2*Math.sin(5*t)))) ** 3;
      phase += tau / rate * (pitch + 85*Math.sin(t*2) + 430*(Math.random()-.5));
      samples[Math.floor(start * rate) + i] += volume * envelope * (.12 + .88*pulses)
        * (Math.sin(phase) + .38*Math.sin(phase * 1.29) + .25*(Math.random()-.5));
    }
  }
  const node = context.createBufferSource();
  const gain = context.createGain();
  node.buffer = buffer;
  node.loop = true;
  node.connect(gain).connect(context.destination);
  node.start();
  return {
    visible: on => on ? context.resume() : context.suspend(),
    stop() {
      gain.gain.setTargetAtTime(0,context.currentTime,.025);
      setTimeout(() => context.close(),150);
    }
  };
}

function mountTree(root, reduced) {
  const controller = new AbortController();
  const { signal } = controller;
  const grove = root.querySelector(".grove");
  const art = grove.querySelector(".grove-art");
  const sound = root.querySelector(".cicadas");
  const toggle = root.querySelector(".motion-toggle");
  const status = root.querySelector(".season-status");
  const weather = createWeather(grove.querySelector("canvas"));
  let audio, revision = 0;
  // Keep cropped stars out of the tab order and their labels inside the viewport.
  const pins = art.querySelectorAll("button");
  const cropObserver = new ResizeObserver(() => {
    const scene = grove.getBoundingClientRect();
    for (const pin of pins) {
      const bounds = pin.getBoundingClientRect();
      const center = bounds.left + bounds.width/2 - scene.left;
      pin.inert = center < 0 || center > scene.width;
      pin.style.setProperty("--offset", (Math.max(64, Math.min(scene.width - 64, center)) - center) + "px");
    }
  });
  cropObserver.observe(grove);
  cropObserver.observe(art);
  let paused = root.dataset.motionPaused === "true" || reduced.matches;
  function silence() {
    audio?.stop();
    audio = null;
    sound.setAttribute("aria-pressed","false");
    sound.title = "开启蝉鸣";
  }
  sound.addEventListener("click", () => {
    if (audio) return silence();
    try {
      audio = startCicadas();
      sound.setAttribute("aria-pressed","true");
      sound.title = "关闭蝉鸣";
    } catch {
      silence();
      showToast("浏览器暂时无法播放蝉鸣。");
    }
  }, { signal });

  function syncMotion() {
    grove.classList.toggle("still",paused);
    toggle.setAttribute("aria-label",toggle.title = paused ? "开启动效" : "暂停动效");
    toggle.classList.toggle("paused",paused);
    weather.play(!paused && !document.hidden);
  }
  function syncControls() {
    const season = grove.dataset.season;
    for (const btn of root.querySelectorAll("[data-pick]")) {
      btn.setAttribute("aria-pressed",btn.dataset.pick === seasonChoice);
      btn.classList.toggle("in-season",btn.dataset.pick === season);
    }
    sound.hidden = season !== "summer";
    if (sound.hidden) silence();
    status.textContent = (seasonChoice === "auto" ? "跟随月份，" : "") + seasons[season] + "季";
  }
  async function switchSeason(next) {
    const id = ++revision;
    const season = next === "auto" ? seasonNow() : next;
    if (season !== grove.dataset.season) {
      const image = new Image();
      image.className = "season-image";
      image.alt = "";
      image.src = "assets/tree/" + season + ".jpg";
      try {
        await image.decode();
      } catch {
        if (!signal.aborted && id === revision) showToast("画面加载失败，请再试一次。");
        return;
      }
      if (signal.aborted || id !== revision) return;
      const old = art.querySelector(".season-image");
      art.prepend(image);
      if (paused || !old.animate) old.remove();
      else {
        const fade = old.animate([{opacity:1},{opacity:0}],{duration:850,easing:"ease-in-out"});
        fade.onfinish = () => old.remove();
      }
      grove.dataset.season = season;
      weather.change(season);
    }
    seasonChoice = next;
    try { localStorage.setItem(seasonKey,next); } catch { /* Session only. */ }
    syncControls();
  }
  for (const btn of root.querySelectorAll("[data-pick]")) {
    btn.addEventListener("click",() => switchSeason(btn.dataset.pick),{signal});
  }
  toggle.addEventListener("click",() => {
    paused = !paused;
    root.dataset.motionPaused = String(paused);
    syncMotion();
  },{signal});
  reduced.addEventListener("change",() => {
    paused = reduced.matches || root.dataset.motionPaused === "true";
    syncMotion();
  },{signal});
  document.addEventListener("visibilitychange",() => {
    audio?.visible(!document.hidden);
    if (!document.hidden && seasonChoice === "auto") switchSeason("auto");
    syncMotion();
  },{signal});
  grove.addEventListener("pointerdown",e => {
    if (paused || e.target.closest("button") || e.button !== 0) return;
    const rect = grove.getBoundingClientRect();
    weather.burst(e.clientX-rect.left,e.clientY-rect.top);
  },{signal,passive:true});
  const clock = setInterval(() => {
    if (seasonChoice === "auto" && seasonNow() !== grove.dataset.season) switchSeason("auto");
  },60000);
  weather.change(grove.dataset.season);
  syncControls();
  syncMotion();
  return () => {
    controller.abort();
    cropObserver.disconnect();
    clearInterval(clock);
    silence();
    weather.destroy();
  };
}
