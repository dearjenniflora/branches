// One light layer behind the native dialog. The letter and photo remain live DOM.
const style = document.createElement('style');
style.textContent = `
#lightbox.stationery[open]{
 animation:none;border:1px solid #d9b477;
 background:radial-gradient(ellipse at 45% 38%,#fffef6 12%,#fff7e3 64%,#f2deb5);
 box-shadow:0 18px 64px #01081799,0 0 48px #ffcb7924,inset 0 0 0 4px #fffbeb,inset 0 0 0 5px #c8a46180
}
#lightbox.stationery::backdrop{background:transparent;backdrop-filter:none;-webkit-backdrop-filter:none}
#lightbox.stationery .close{color:#714523;background:#eeddbd92;border-color:#a0794136;top:16px;right:16px}
#lightbox.stationery .row button{border-color:#b0884836;color:#694821}
#lightbox.stationery #letter{padding:40px 22px 14px}
#lightbox.stationery #letter:before{content:'✦　圣诞邮局来信　✦';display:block;text-align:center;color:#932e30;font:600 13px/1.5 "Songti SC",serif;letter-spacing:.14em;margin-bottom:15px}
.mail-night{position:fixed;inset:0;z-index:2147483646;pointer-events:none;
 background:radial-gradient(ellipse at 50% 46%,#64381957,#061126b8 52%,#010513e8);animation:nightfall .58s ease-out both}
@keyframes nightfall{from{opacity:0}}
`;
document.head.append(style);

const tau = 2 * Math.PI;
const progress = (t, a, b) => Math.min(1, Math.max(0, (t-a)/(b-a)));
function ease(t,a,b) {
  const p = progress(t,a,b);
  return p*p*(3-2*p);
}

function gleam(ctx,x,y,size,opacity,star) {
  if (opacity <= 0) return;
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.translate(x,y);
  ctx.scale(size,size);
  const halo = ctx.createRadialGradient(0,0,0,0,0,1);
  halo.addColorStop(0,'#fffde9');
  halo.addColorStop(.12,'#ffe595ec');
  halo.addColorStop(.36,'#ffbf5970');
  halo.addColorStop(1,'#ffad4200');
  ctx.fillStyle=halo;
  ctx.fillRect(-1,-1,2,2);
  if (star) {
    ctx.fillStyle='#fffbe3';
    ctx.beginPath();
    ctx.moveTo(0,-1);
    for(let i=0;i<4;i++){
      ctx.quadraticCurveTo(.035,-.035,1,0);
      ctx.rotate(Math.PI/2);
    }
    ctx.fill();
  }
  ctx.restore();
}

function paintMail(ctx,closed,base,angle,lift,flash) {
  if (!angle) {
    ctx.drawImage(closed,0,0,320,216);
  } else {
    ctx.drawImage(base,0,0,320,216);
    // Hinge along the back edge. The inner lining catches the seal's reflection.
    const fold = Math.cos(angle*Math.PI);
    ctx.save();
    ctx.translate(160,18);
    ctx.scale(1+.045*Math.sin(angle*Math.PI),fold);
    if (fold>0) {
      ctx.translate(-160,-18);
      ctx.beginPath();
      ctx.moveTo(16,18); ctx.lineTo(160,95); ctx.lineTo(304,18);
      ctx.closePath();
      ctx.arc(160,68,26,0,tau,true);
      ctx.clip();
      ctx.drawImage(closed,0,0,320,216);
    } else {
      const silk=ctx.createLinearGradient(0,0,0,82);
      silk.addColorStop(0,'#ad753a');silk.addColorStop(.6,'#ebc982');silk.addColorStop(1,'#fff8e2');
      ctx.fillStyle=silk;
      ctx.beginPath();
      ctx.moveTo(-144,0);ctx.lineTo(0,86);ctx.lineTo(144,0);ctx.fill();
      ctx.strokeStyle='#fff1bb';ctx.lineWidth=2;ctx.stroke();
    }
    ctx.restore();
    if (lift>0) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(23,-220);ctx.lineTo(297,-220);ctx.lineTo(297,20);
      ctx.lineTo(160,90);ctx.lineTo(23,20);ctx.clip();
      const y=86-230*lift;
      ctx.fillStyle='#fff7df';ctx.fillRect(28,y,264,240);
      ctx.strokeStyle='#be9558';ctx.strokeRect(35,y+7,250,226);
      ctx.fillStyle='#a07640';ctx.font='20px serif';ctx.textAlign='center';ctx.fillText('·   ✦   ·',160,y+36);
      ctx.restore();
    }
  }
  gleam(ctx,160,68-55*angle,74,flash,true);
}

let current;
export function unfold(viewer,first,frame,tilt,paint) {
  if (!viewer.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!first) {
    current?.finish();
    const note=viewer.querySelector('#sample-note, #letter');
    note?.animate([{opacity:.25,transform:'translateY(6px)'},{opacity:1,transform:'none'}],
      {duration:275,easing:'ease-out'});
    return;
  }
  current?.remove();
  const layer=document.createElement('div');
  layer.className='mail-night';
  layer.setAttribute('aria-hidden','true');
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  if (!ctx) return;
  const w=innerWidth,h=innerHeight,ratio=Math.min(2, devicePixelRatio, Math.sqrt(1650000/(w*h)));
  canvas.width=w*ratio;canvas.height=h*ratio;
  canvas.style.cssText='width:100%;height:100%;display:block';
  ctx.scale(ratio,ratio);
  const closed=paint(false),base=paint(true);
  const {X,Y,side}=frame;
  const span=Math.min(w*.86,h*.60,384);
  const path=t=>{
    const p=ease(t,0,610),arc=Math.sin(p*Math.PI);
    return [X+(w*.5-X)*p+arc*span*(X < w/2 ? .065 : -.065),
      Y+(h*.5-Y)*p-arc*span*.125];
  };
  const dust=Array.from({length:64},(_,i)=>{
    const trail=i<28;
    const start=trail?i*17:415+Math.random()*295;
    const [x,y]=path(start);
    const a=Math.random()*tau,d=span*(trail ? .14 : .27+Math.random()*.51);
    return {start,x,y,dx:d*Math.cos(a),dy:d*Math.sin(a),life:390+Math.random()*530,
      size:i%8?3+Math.random()*7:16,star:i%8===0};
  });
  viewer.classList.add('stationery');
  layer.append(canvas);
  document.body.append(layer);
  const paper=viewer.animate([
    {opacity:0,transform:'translateY(12%) scale(.65)'},
    {opacity:0,transform:'translateY(12%) scale(.65)',offset:.59,easing:'cubic-bezier(.32,.05,.26,1)'},
    {opacity:1,transform:'translateY(-1.6%) scale(.995)',offset:.88,easing:'ease-in-out'},
    {opacity:1,transform:'none'}
  ],{duration:1210,easing:'linear'});
  const ink=viewer.querySelector('#sample-note, #letter')?.animate(
    [{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],
    {delay:899,duration:480,fill:'backwards',easing:'ease-out'});
  let raf;
  function finish(){
    cancelAnimationFrame(raf);
    canvas.remove();
    canvas.width=canvas.height=0;
    paper.cancel();
    ink?.cancel();
  }
  function remove(){
    finish();
    viewer.removeEventListener('close',remove);
    window.removeEventListener('resize',finish);
    layer.remove();
    viewer.classList.remove('stationery');
    current=null;
  }
  current={finish,remove};
  viewer.addEventListener('close',remove,{once:true});
  window.addEventListener('resize',finish,{once:true});
  const start=performance.now();
  function tick(now){
    if (!viewer.open) return remove();
    const t=now-start;
    if (t>=1640) return finish();
    ctx.clearRect(0,0,w,h);
    const [x,y]=path(t);
    const p=ease(t,0,625),drop=ease(t,720,1130);
    const width=side*1.1*(1-p)+span*p;
    gleam(ctx,x,y,width*.86,.39*p*(1-ease(t,735,1320)),false);
    for(const bit of dust){
      const age=progress(t,bit.start,bit.start+bit.life);
      if(age<=0||age>=1)continue;
      const f=1-(1-age)**2;
      gleam(ctx,bit.x+bit.dx*f,bit.y+bit.dy*f-34*age*age,
        bit.size*(1-.36*age),Math.sin(Math.PI*age),bit.star);
    }
    if (t<1110) {
      ctx.save();
      ctx.translate(x,y+span*(.08*ease(t,465,735)+.47*drop));
      ctx.rotate(tilt*(1-p)-.081*Math.sin(Math.PI*p)+.045*drop);
      ctx.scale(width/320,width/320);
      ctx.translate(-160,-108);
      ctx.globalAlpha=1-ease(t,837,1110);
      paintMail(ctx,closed,base,ease(t,506,820),ease(t,665,960),Math.sin(Math.PI*progress(t,340,701)));
      ctx.restore();
    }
    raf=requestAnimationFrame(tick);
  }
  tick(start);
}
