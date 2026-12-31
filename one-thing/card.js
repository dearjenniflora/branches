import qrcodegen from '../christmas/vendor/qrcodegen.js';
const card=document.querySelector('canvas'),c=card.getContext('2d');
export const state={owner:'',art:1,hint:0,url:''};
const demo={from:'阿布',task:'去旧货市场，找一件和你同岁的东西。',story:'翻到一本和我同年出生的日历。我的生日那页，有人用铅笔写着“去接小狗”。原来那天也有一只小狗，第一次回家。',art:1};
const prompts=[
 demo.task,
 '和我各做一道小时候最爱吃的菜，交换童年。',
 '去图书馆，凭书名替我挑一本书。',
 '找个观景台，等这座城市亮起第一盏灯。',
 '录一段你那里的雨声，寄给晴天的我。',
 '把一张旧车票折成纸鹤，带它再去一次那座城。',
 '一个人当一天游客，逛逛自己住的城市。',
 '学会一首我最爱的歌，下次见面唱给我听。',
 '给家里最老的物件拍张肖像，问问它的来历。',
 '光脚去沙滩上走走，替我写一句给海的话。'
];
const palettes=[
 ['#4133cf','#ffdc35','#ff92be','#ff5c3d','#f28928','电光蓝'],
 ['#a72452','#fff039','#ffb4db','#ff7942','#fa9823','莓果红'],
 ['#00665f','#caff54','#ffc38b','#ff6357','#fdb543','薄荷绿']
];
const artSource="<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"1080\" height=\"520\" viewBox=\"0 0 1080 520\">\n<defs>\n <path id=\"spark\" d=\"M0 -45 Q5 -6 36 0 Q5 6 0 45 Q-5 6 -36 0 Q-5 -6 0 -45\" fill=\"ivory\"/>\n <path id=\"star\" d=\"M0 -50 L14 -17 52 -15 23 10 33 46 0 26 -33 46 -23 10 -52 -15 -14 -17Z\" fill=\"gold\" stroke=\"#201934\" stroke-width=\"7\" stroke-linejoin=\"round\"/>\n</defs>\n<g stroke-linecap=\"round\" stroke-linejoin=\"round\">\n<g fill=\"none\" stroke=\"ivory\" stroke-width=\"5\">\n<path d=\"M32 357C207 229 99 458 57 405S143 275 343 279\" stroke-dasharray=\"10 15\"/>\n<path d=\"M842 357C1009 374 1017 257 943 285C865 324 997 355 1059 260\" stroke-dasharray=\"10 15\"/>\n<path d=\"M112 174l85 7m-25-23 48 8M718 80l80-42m-41 51 99-40M534 451l183-54m-91 5 47-13\" opacity=\".9\"/>\n</g>\n<use href=\"#star\" transform=\"translate(103 91) rotate(-15) scale(.87)\"/>\n<use href=\"#star\" transform=\"translate(863 422) rotate(12) scale(.78)\"/>\n<use href=\"#spark\" transform=\"translate(888 82) scale(.7)\"/>\n<use href=\"#spark\" transform=\"translate(979 180) scale(.95)\"/>\n<use href=\"#spark\" transform=\"translate(243 83) scale(.58)\"/>\n<use href=\"#spark\" transform=\"translate(772 334) scale(.62)\"/>\n<use href=\"#spark\" transform=\"translate(75 240) scale(.39)\"/>\n<use href=\"#spark\" transform=\"translate(348 461) scale(.62)\"/>\n<use href=\"#spark\" transform=\"translate(681 29) scale(.4)\"/>\n<g fill=\"peachpuff\" stroke=\"#201934\" stroke-width=\"5\">\n<circle cx=\"168\" cy=\"251\" r=\"11\"/><circle cx=\"942\" cy=\"391\" r=\"13\"/><circle cx=\"388\" cy=\"54\" r=\"11\"/>\n</g>\n<g stroke=\"#201934\" stroke-width=\"10\" fill=\"ivory\">\n<!-- tail and hind paw -->\n<path d=\"M465 275C368 277 355 145 295 151C245 155 236 229 284 228C316 227 295 200 309 204C327 211 340 345 478 323Z\"/>\n<path d=\"M573 295Q657 253 673 319C676 363 630 378 607 340L555 349Z\"/>\n<!-- scarf in flight -->\n<path fill=\"tomato\" d=\"M526 208C436 86 361 193 286 65L338 80 330 37C407 126 459 36 535 167Z\"/>\n<path fill=\"none\" stroke-width=\"6\" d=\"M359 98Q382 115 409 111M450 136l15 6\"/>\n<!-- pencil -->\n<g transform=\"translate(545 298) rotate(-20)\">\n<path d=\"M-354-49H260L401 0 260 49H-354Q-395 49-395 8V-8Q-395-49-354-49Z\" fill=\"peachpuff\"/>\n<path d=\"M-290-49H260Q287-36 260-16Q287 0 260 16Q287 36 260 49H-290Z\" fill=\"gold\"/>\n<path d=\"M-295 16H260Q287 36 260 49H-295Z\" fill=\"darkorange\" stroke-width=\"6\"/>\n<path d=\"M-295-16H260\" fill=\"none\" stroke-width=\"6\"/>\n<path d=\"M-334-49H-279V49H-334Z\" fill=\"ivory\"/>\n<path d=\"M-315-35V36M-298-35V36\" fill=\"none\" stroke-width=\"5\"/>\n<path d=\"M344-19 401 0 344 19Q360 0 344-19Z\" fill=\"#201934\"/>\n</g>\n<!-- cat leaping over pencil -->\n<path d=\"M536 179C486 184 365 273 416 347Q439 377 481 358C487 380 495 414 524 407C568 400 556 351 538 310Q559 284 602 262C626 259 677 270 686 240C696 205 645 198 605 202Z\"/>\n<path d=\"M485 366Q471 319 487 304M516 403l-3-15m19 12-3-15M659 253l-3-13m18 8-4-13\" stroke-width=\"6\" fill=\"none\"/>\n<path d=\"M480 186Q478 231 588 240Q621 235 626 209L570 174Z\" fill=\"tomato\"/>\n<!-- head -->\n<path d=\"M476 142Q466 127 458 53Q458 28 481 39L539 69Q560 60 591 63L631 21Q647 6 653 28L672 98C736 182 648 223 574 219Q444 217 476 142Z\"/>\n<path d=\"M483 93l-6-32 33 19M613 65l25-24 7 39\" fill=\"peachpuff\" stroke=\"none\"/>\n<ellipse cx=\"563\" cy=\"127\" rx=\"9\" ry=\"15\" fill=\"#201934\" stroke=\"none\"/>\n<ellipse cx=\"646\" cy=\"112\" rx=\"9\" ry=\"15\" fill=\"#201934\" stroke=\"none\"/>\n<g stroke-width=\"7\" fill=\"none\"><path d=\"M598 142l14-3-5 9zM607 148Q599 171 584 156M607 148Q624 166 632 147M524 154l-63-7m64 24-56 12M670 127l48-17m-48 33 55 1\"/></g>\n<path stroke=\"tomato\" stroke-width=\"13\" d=\"M544 158l11-2m101-18 6-2\"/>\n</g>\n<path d=\"M148 481l-58 19m125-5-32 11\" stroke=\"gold\" stroke-width=\"8\" fill=\"none\"/>\n</g></svg>\n";
const images=palettes.map(([base,yellow,pink,red,orange])=>{
 const i=new Image();
 i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(artSource.replaceAll('ivory','#fff9e8').replaceAll('gold',yellow).replaceAll('peachpuff',pink).replaceAll('tomato',red).replaceAll('darkorange',orange));
 return i
});
const font='"PingFang SC","Microsoft YaHei",sans-serif',inkColor='#201934',paper='#fffae9';
function ink(t,x,y,size,color=inkColor,weight=700,max=945,face=font){
 c.fillStyle=color;c.font=weight+' '+size+'px '+face;c.fillText(t,x,y,max)
}
function paragraph(t,y,limit,height,color=inkColor,weight=600){
 let size=limit,lines;
 do{
  lines=[];let line='';c.font=weight+' '+size+'px '+font;
  for(const ch of t){if(c.measureText(line+ch).width>900 && !'。！？、，」”'.includes(ch)){lines.push(line);line=''}line+=ch}
  lines.push(line);
  if(lines.length===2){
   const splits=[];
   for(let i=1;i<t.length-1;i++){
    if('，。？！、'.includes(t[i])||/[\uD800-\uDBFF]/.test(t[i-1]))continue;
    let a=t.slice(0,i),b=t.slice(i),w1=c.measureText(a).width,w2=c.measureText(b).width;
    if(Math.max(w1,w2)<=920)splits.push({a,b,cost:Math.abs(w1-w2)-('，。？！'.includes(a.at(-1))?270:0)})
   }
   if(splits.length){const {a,b}=splits.sort((a,b)=>a.cost-b.cost)[0];lines=[a,b]}
  }
  if(lines.length*size*1.4<=height)break;
  size--;
 }while(size>18);
 lines.forEach((line,n)=>ink(line,72,y+size*(1+n*1.4),size,color,weight));
}
function draw(n=null){
 const hint=state.hint;
 const art=(n?.art||state.art)-1,[base,yellow]=palettes[art],seam=n?696:925;
 c.clearRect(0,0,1080,1440);c.save();
 c.beginPath();c.roundRect(6,6,1068,1428,35);c.closePath();
 const ticket=new Path2D();ticket.roundRect(6,6,1068,1428,35);
 c.clip(ticket);
 c.fillStyle=paper;c.fillRect(0,0,1080,1440);
 c.fillStyle=base;c.fillRect(0,0,1080,seam);
 c.fillStyle=yellow;c.beginPath();c.roundRect(65,53,275,67,34);c.fill();
 ink(n?'✷  支线回信':'✷  人生支线票',90,100,35,inkColor,800,230);
 c.textAlign='right';ink('一件小事   /   2027',1009,102,41,paper,700);c.textAlign='left';
 if(n){
  ink('你说的那件事，我去做了！',65,235,90,yellow,900);
  c.drawImage(images[art],95,255,890,427);
  ink('你当时说',72,794,38,base);
  paragraph(n.task,823,51,190);
  ink('后来呢？',72,1084,38,base);
  paragraph(n.story,1103,44,210,inkColor,500);
  card.setAttribute('aria-label',n.task+' '+n.story)
 }else{
  ink('给我的 2027',62,254,132,paper,900);
  ink('安排一件小事吧！',55,398,129,yellow,900,989);
  c.drawImage(images[art],20,402,1040,501);
  ink('让你偶然的一句话，长成我人生里的一段故事。',67,1030,47,inkColor,800,947);
  ink('比 如',73,1129,37,base,800);
  if(state.url){
   const Q=qrcodegen.QrCode,qr=Q.encodeText(state.url,Q.Ecc.MEDIUM);
   const size=Math.floor(253/(qr.size+8)),left=Math.floor(890-qr.size*size/2),top=Math.floor(1202-qr.size*size/2);
   c.fillStyle='#fff';c.fillRect(763,1075,254,254);
   c.fillStyle='#100b1d';
   for(let y=0;y<qr.size;y++)for(let x=0;x<qr.size;x++)if(qr.getModule(x,y))c.fillRect(left+x*size,top+y*size,size,size);
   const parts=Array.from(prompts[hint]);
   let width=Math.ceil(parts.length/2);
   const comma=parts.indexOf('，')+1;
   if(comma&&Math.max(comma,parts.length-comma)<=16)width=comma;
   ink(parts.slice(0,width).join(''),72,1212,45,inkColor,650,665);
   ink(parts.slice(width).join(''),72,1281,45,inkColor,650,665);
  }else paragraph(prompts[hint],1164,51,157);
  card.setAttribute('aria-label','给我的 2027 安排一件小事吧！让你偶然的一句话，长成我人生里的一段故事。比如，'+prompts[hint])
 }
 c.fillStyle=inkColor;c.fillRect(72,1332,936,3);
 ink(state.owner.trim()||'一件小事  ×  枝间',72,1401,34,inkColor,700,435);
 c.textAlign='right';ink(n?'2027    /    故事存根':state.url?'扫码留纸条，等我回信 ↗':'等我做了，就给你回信',1006,1400,36,base);
 c.strokeStyle=inkColor;c.lineWidth=6;c.setLineDash([19,15]);c.beginPath();c.moveTo(35,seam);c.lineTo(1045,seam);c.stroke();c.setLineDash([]);
 // Paper grain stays fixed when the signature changes.
 let seed=527;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 for(let k=0;k<47000;k++){c.fillStyle=k%2?'#ffffff1c':'#20053417';c.fillRect(rand()*1080,rand()*1440,1+rand()*2,1+rand()*2)}
 c.restore();
 c.save();c.lineWidth=10;c.strokeStyle=inkColor;c.stroke(ticket);
 for(const x of [5,1075]){
  c.beginPath();c.arc(x,seam,33,0,Math.PI*2);c.globalCompositeOperation='destination-out';c.fill();c.globalCompositeOperation='source-over';c.save();c.clip(ticket);c.stroke();c.restore()
 }
 c.restore();
}

export {demo,draw,images,palettes,prompts};
