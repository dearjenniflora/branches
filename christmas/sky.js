// A single background surface, independent of the downloadable poster.
const tau = Math.PI * 2;
const random = Math.random;
const wrap = (n, span) => ((n % span) + span) % span;

function crystal() {
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 64;
  const pen = sprite.getContext("2d");
  pen.translate(32, 32);
  pen.strokeStyle = "#f1f9ff";
  pen.lineWidth = 2.6;
  pen.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    pen.moveTo(0, 0);
    pen.lineTo(0, 29);
    for (const y of [11, 19]) {
      pen.moveTo(-6, y + 5);
      pen.lineTo(0, y);
      pen.lineTo(6, y + 5);
    }
    pen.rotate(tau / 6);
  }
  pen.stroke();
  return sprite;
}

class PostalSky extends HTMLElement {
  connectedCallback() {
    if (this.hidden) return;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    this.replaceChildren(canvas);
    const flake = crystal();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let w, h, snow, stars, depth, step, frame, last, time = 0, nextMeteor = 1.5;
    let meteor;
    const resize = () => {
      w = this.clientWidth;
      h = this.clientHeight;
      if (!w || !h) return;
      const scale = Math.min(devicePixelRatio || 1, 1.75, 1800 / Math.max(w, h));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const count = Math.min(380, Math.max(90, Math.round(w * h / 2350)));
      snow = Array.from({ length: count }, (_, i) => ({
        x: random() * w, y: random() * h, phase: random() * tau,
        z: i % 15 ? random() ** 1.5 : 1, crystal: i % 15 === 0
      }));
      stars = Array.from({ length: Math.ceil(count / 4) }, () => ({
        x: random() * w, y: random() * h * .85, phase: random() * tau
      }));
      const sections = Math.ceil(w / 14);
      step = w / sections;
      const previous = depth;
      depth = Array.from({ length: sections + 1 }, (_, i) =>
        previous?.[Math.round(i / sections * (previous.length - 1))] || 0);
      draw(0);
    };

    // Each landing adds a little snow to its neighbours. The middle stays low
    // so the ridge never rises over the footer or covers a control.
    function bank(i) {
      const edge = Math.abs(2 * i / (depth.length - 1) - 1) ** 4;
      return 2 + edge * 8 + Math.min(1, depth[i]) *
        (13 + edge * 25 + 3.4 * Math.cos(i * .48) + 2.2 * Math.sin(i * .96));
    }
    function settle(x) {
      const hit = Math.round(x / step);
      for (let i = Math.max(0, hit - 3); i <= Math.min(depth.length - 1, hit + 3); i++) {
        depth[i] = Math.min(1, depth[i] + .073 * (4 - Math.abs(i - hit)));
      }
    }
    function drift(offset, color) {
      ctx.beginPath();
      ctx.moveTo(0, h);
      let y = h - bank(0) - offset;
      ctx.lineTo(0, y);
      for (let i = 1; i < depth.length; i++) {
        const next = h - bank(i) - offset * (1 + .56 * Math.cos(i * .25));
        ctx.quadraticCurveTo((i - 1) * step, y, (i - .5) * step, (y + next) / 2);
        y = next;
      }
      ctx.lineTo(w, y);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
    function shootingStar() {
      if (time >= nextMeteor) {
        meteor = { start: time, x: w * (.65 + random() * .39), y: 48 + random() * h * .21 };
        nextMeteor = time + 7 + random() * 7;
      }
      if (!meteor) return;
      const t = (time - meteor.start) / 1.55;
      if (t >= 1) { meteor = null; return; }
      const reach = Math.min(580, w * .8);
      ctx.save();
      ctx.translate(meteor.x - reach * t, meteor.y + reach * t * .36);
      ctx.rotate(-.346);
      ctx.globalAlpha = Math.sin(t * Math.PI);
      const trail = Math.min(185, reach * .5);
      const shine = ctx.createLinearGradient(0, 0, trail, 0);
      shine.addColorStop(0, "#fff6ce");
      shine.addColorStop(.26, "#b4e1ffbd");
      shine.addColorStop(1, "#9cbaff00");
      ctx.fillStyle = shine;
      ctx.beginPath();
      ctx.moveTo(0, -1.25);
      ctx.lineTo(trail, 0);
      ctx.lineTo(0, 1.25);
      ctx.fill();
      ctx.shadowColor = "#ffe5ac";
      ctx.shadowBlur = 10;
      ctx.fillStyle = "#fff8da";
      ctx.fillRect(-1, -5, 1.6, 10);
      ctx.fillRect(-5, -1, 10, 1.6);
      ctx.restore();
    }
    function draw(dt) {
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#ffe9b9";
      for (const star of stars) {
        ctx.globalAlpha = .45 + .4 * Math.sin(time * 1.6 + star.phase);
        ctx.fillRect(star.x - 2.3, star.y, 5.6, 1);
        ctx.fillRect(star.x, star.y - 2.3, 1, 5.6);
      }
      ctx.globalAlpha = 1;
      shootingStar();
      ctx.fillStyle = "#f3f9ff";
      const wind = 12 * Math.sin(time * .54);
      for (const f of snow) {
        f.x = wrap(f.x + dt * (wind + (6 + 15 * f.z) * Math.cos(time + f.phase)), w);
        f.y += dt * (17 + 52 * f.z);
        if (f.y >= h - bank(Math.round(f.x / step))) {
          if (dt) settle(f.x);
          f.y = -10;
          f.x = random() * w;
        }
        ctx.globalAlpha = .28 + .47 * f.z + .1 * Math.cos(f.phase + time);
        if (f.crystal) {
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.phase + time * .48);
          const r = 5 + f.phase * .8;
          ctx.drawImage(flake, -r, -r, r * 2, r * 2);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, .65 + 1.65 * f.z, 0, tau);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      drift(4, "#8daed582");
      drift(1.4, "#f1f8ff");
      drift(0, "#c0d6ed");
    }
    function tick(now) {
      const elapsed = now - last;
      if (elapsed >= 1000 / 30 - 1) {
        const dt = Math.min(elapsed, 90) / 1000;
        time += dt;
        last = now;
        draw(dt);
      }
      frame = requestAnimationFrame(tick);
    }
    function play() {
      cancelAnimationFrame(frame);
      if (document.hidden || reduced.matches) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(this);
    document.addEventListener("visibilitychange", play);
    reduced.addEventListener("change", play);
    play();
    this.stop = () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", play);
      reduced.removeEventListener("change", play);
    };
  }
  disconnectedCallback() { this.stop?.(); }
}

if (!customElements.get("postal-sky")) customElements.define("postal-sky", PostalSky);
