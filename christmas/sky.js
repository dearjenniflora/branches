// A single background surface, independent of the downloadable poster.
const tau = Math.PI * 2;
const random = Math.random;
const accumulationSeconds = 20;
const wrap = (n, span) => ((n % span) + span) % span;
const moonlight = [[15, "#9fc5fc12"], [8, "#c7dfff29"], [4, "#e4f2ff52"], [1.6, "#f4faffb3"]];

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
    let w, h, snow, stars, ridge, step, shade, frame, last, time = 0, nextMeteor = 1.5;
    let meteor;
    const resize = () => {
      const oldWidth = w, oldHeight = h;
      if (!this.clientWidth || !this.clientHeight) return;
      w = this.clientWidth;
      h = this.clientHeight;
      const scale = Math.min(devicePixelRatio || 1, 1.75, 1800 / Math.max(w, h));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const count = Math.min(380, Math.max(90, Math.round(w * h / 2350)));
      // Mobile browser chrome can resize the sky while the snow is falling.
      const relocate = point => ({
        ...point, x: point.x * w / oldWidth, y: point.y * h / oldHeight
      });
      snow = Array.from({ length: count }, (_, i) => snow?.[i] ? relocate(snow[i]) : ({
        x: random() * w, y: random() * h, phase: random() * tau,
        z: i % 15 ? random() ** 1.5 : 1, crystal: i % 15 === 0
      }));
      stars = Array.from({ length: Math.ceil(count / 4) }, (_, i) => stars?.[i] ? relocate(stars[i]) : ({
        x: random() * w, y: random() * h * .85, phase: random() * tau
      }));
      const sections = Math.ceil(w / 14);
      step = w / sections;
      const previous = ridge;
      ridge = Array.from({ length: sections + 1 }, (_, i) => {
        const edge = (2 * i / sections - 1) ** 4;
        const point = {
          base: 2 + edge * 8,
          capacity: 13 + edge * 25 + 3.4 * Math.cos(i * .48) + 2.2 * Math.sin(i * .96),
          target: 0, level: 0, speed: 0
        };
        if (previous) {
          const pos = i / sections * (previous.length - 1);
          const a = previous[Math.floor(pos)], b = previous[Math.ceil(pos)];
          for (const key of ["target", "level", "speed"]) {
            point[key] = a[key] + (b[key] - a[key]) * (pos % 1);
          }
        }
        return point;
      });
      shade = ctx.createLinearGradient(0, h - 50, 0, h);
      shade.addColorStop(0, "#dfeeff");
      shade.addColorStop(.68, "#b4cce8");
      shade.addColorStop(1, "#718eb6");
      draw(0);
    };

    // Spread a landing continuously across the ridge, even between samples.
    function settle(x, size) {
      const center = x / step;
      const radius = 4.5;
      for (let i = Math.max(0, Math.ceil(center - radius)); i < ridge.length && i <= center + radius; i++) {
        const weight = .5 + .5 * Math.cos(Math.PI * (i - center) / radius);
        ridge[i].target = Math.min(1, ridge[i].target + (.04 + .035 * size) * weight);
      }
    }

    function easeSnow(dt) {
      // Critically damped motion keeps velocity continuous on overlapping hits.
      const rate = 6.5, decay = Math.exp(-rate * dt);
      const progress = Math.min(1, time / accumulationSeconds);
      for (const p of ridge) {
        const gap = p.level - p.target;
        const slope = p.speed + rate * gap;
        p.level = p.target + (gap + slope * dt) * decay;
        p.speed = (p.speed - rate * slope * dt) * decay;
        // Landings vary the local contour, but all screen sizes finish together.
        const depth = progress + .7 * progress * (1 - progress) * (p.level - progress);
        p.y = h - p.base - p.capacity * depth;
      }
    }

    function surfaceAt(x) {
      const pos = x / step;
      const i = Math.min(Math.floor(pos), ridge.length - 2);
      return ridge[i].y + (ridge[i + 1].y - ridge[i].y) * (pos - i);
    }

    function drawBank() {
      ctx.beginPath();
      ctx.moveTo(-12, h + 12);
      ctx.lineTo(-12, ridge[0].y);
      ctx.lineTo(0, ridge[0].y);
      for (let i = 1; i < ridge.length; i++) {
        const y = ridge[i - 1].y;
        ctx.quadraticCurveTo((i - 1) * step, y, (i - .5) * step, (y + ridge[i].y) / 2);
      }
      ctx.lineTo(w, ridge[ridge.length - 1].y);
      ctx.lineTo(w + 12, ridge[ridge.length - 1].y);
      ctx.lineTo(w + 12, h + 12);
      ctx.closePath();
      ctx.fillStyle = shade;
      ctx.fill();
      // Feather the moonlit edge into the sky without a full-canvas blur.
      ctx.lineJoin = "round";
      for (const [width, color] of moonlight) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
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
      easeSnow(dt);
      ctx.fillStyle = "#f3f9ff";
      const wind = 12 * Math.sin(time * .54);
      for (const f of snow) {
        const gap = surfaceAt(f.x) - f.y;
        const t = Math.max(0, Math.min(1, (gap + 2) / (8 + 9 * f.z)));
        const fade = t * t * (3 - 2 * t);
        f.x = wrap(f.x + dt * fade * (wind + (6 + 15 * f.z) * Math.cos(time + f.phase)), w);
        f.y += dt * (14 + 41 * f.z) * (.48 + .52 * fade);
        if (f.y >= surfaceAt(f.x)) {
          if (dt) settle(f.x, f.z);
          f.y = -10;
          f.x = random() * w;
          continue;
        }
        ctx.globalAlpha = fade * (.28 + .47 * f.z + .1 * Math.cos(f.phase + time));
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
      drawBank();
    }
    function tick(now) {
      const elapsed = now - last;
      if (elapsed >= 1000 / 60 - 1) {
        const dt = Math.min(elapsed, 90) / 1000;
        time += dt;
        last = now;
        draw(dt);
      }
      frame = requestAnimationFrame(tick);
    }
    const play = () => {
      cancelAnimationFrame(frame);
      if (document.hidden || this.hasAttribute("paused") || reduced.matches) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(this);
    document.addEventListener("visibilitychange", play);
    this.addEventListener("postal-motion", play);
    reduced.addEventListener("change", play);
    play();
    this.stop = () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", play);
      this.removeEventListener("postal-motion", play);
      reduced.removeEventListener("change", play);
    };
  }
  disconnectedCallback() { this.stop?.(); }
}

if (!customElements.get("postal-sky")) customElements.define("postal-sky", PostalSky);
