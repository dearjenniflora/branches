// Seasonal particles and short gusts on the tree.
function createWeather(canvas) {
  const ctx = canvas.getContext("2d");
  const rand = (lo,hi) => lo + Math.random() * (hi-lo);
  const petal = new Path2D("M-7 0Q-7-6 2-4Q10-4 6 0Q9 6 0 4Q-5 3-7 0Z");
  const leaf = new Path2D("M-10 0 Q-5-11 10-1 Q6 9-10 0Z");
  let w, h, frame, last, mode, particles = [];
  function make(initial = false) {
    const depth = rand(.3,1);
    return { x:rand(0,w+65),y:initial?rand(0,h):-14,depth,t:rand(0,20),
      speed:rand(30,74)*depth, spin:rand(-2.2,2.2),life:0,
      color:(mode==="spring"?["#ffb6ab","#f5898a","#fff0d3"]:["#c34213","#f2941a","#ae4c16"])[Math.floor(rand(0,3))] };
  }
  function reset() {
    const density = {spring:52,summer:65,autumn:37,winter:182}[mode];
    particles = Array.from({length:Math.round(density*Math.min(1.45,Math.max(.5,w*h/1050000)))},()=>make(true));
  }
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio,2,Math.sqrt(3000000/(w*h)));
    canvas.width = w*ratio;
    canvas.height = h*ratio;
    ctx?.setTransform(ratio,0,0,ratio,0,0);
    reset();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now-last < 30) return;
    const dt = Math.min((now-last)/1000,.07);
    last = now;
    ctx.clearRect(0,0,w,h);
    for (let i=particles.length-1;i>=0;i--) {
      const p=particles[i], d=p.depth;
      p.t+=dt;
      const firefly = mode==="summer";
      p.x+=dt*((firefly?0:-p.speed*.35)+Math.sin(p.t*1.6)*d*33);
      p.y+=dt*(firefly ? -p.speed*.28+Math.cos(p.t)*14 : p.speed);
      if(p.life>0) {
        p.x+=p.vx*dt;
        p.y+=p.vy*dt;
        p.vy+=dt*60;
        p.life-=dt;
        if(p.life<=0){particles.splice(i,1);continue;}
      } else if (p.x < -28 || p.y > h+24 || p.y < -28) {
        particles[i]=make();
        if(firefly)particles[i].y=h;
        continue;
      }
      ctx.save();
      ctx.translate(p.x,p.y);
      ctx.globalAlpha=(.35+d*.65)*(p.life?Math.min(p.life,1):1);
      if (firefly || mode==="winter") {
        ctx.fillStyle=firefly?"#fff397":"#fff";
        if(firefly){
          ctx.globalAlpha*=.52+.48*Math.sin(p.t*2);
          ctx.shadowColor="#ffc12f";
          ctx.shadowBlur=10;
        }
        ctx.beginPath();
        ctx.arc(0,0,(firefly?2.35:3.2)*d,0,Math.PI*2);
        ctx.fill();
      } else {
        ctx.rotate(p.t*p.spin);
        ctx.scale(d,d*Math.cos(p.t*2.6));
        ctx.fillStyle=p.color;
        ctx.fill(mode==="spring"?petal:leaf);
        if(mode==="autumn"){ctx.fillStyle="#ffce6c";ctx.fillRect(-10,0,17,.7);}
      }
      ctx.restore();
    }
  }
  function play(on) {
    cancelAnimationFrame(frame);
    if(!ctx)return;
    ctx.clearRect(0,0,w,h);
    if(on){last=performance.now();frame=requestAnimationFrame(tick);}
  }
  return {
    change(season){mode=season;resize();},
    play,
    burst(x,y){
      if(particles.length>330)return;
      for(let i=0;i<12;i++)particles.push({...make(),x,y,life:rand(1.2,2.8),vx:rand(-70,70),vy:rand(-125,-32)});
    },
    destroy(){observer.disconnect();cancelAnimationFrame(frame);}
  };
}
