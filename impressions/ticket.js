// Render from local artwork and the public invitation only. No received messages enter the poster.
const ticket=(()=>{
  const colors=[["#4634d4","电光紫"],["#b11e55","莓果红"],["#006761","薄荷绿"]];
  const ink="#211932",cream="#fff9e7",yellow="#ffde37";
  const image=new Image();
  image.src="snapshots.svg";
  let theme=0;
  function buttons() {
    return '<div class="swatches" role="group" aria-label="海报配色">'+colors.map(([color,name],i)=>
      `<button type="button" data-tint="${i}" aria-pressed="${i===theme}"><i style="background:${color}"></i>${name}</button>`).join("")+'</div>';
  }
  function bind(container,refresh) {
    const choices=container.querySelectorAll("[data-tint]");
    for(const btn of choices)btn.onclick=()=>{
      theme=Number(btn.dataset.tint);
      for(const b of choices)b.setAttribute("aria-pressed",String(b===btn));
      refresh();
    };
  }
  async function paint(canvas,year,name="",url="") {
    const color=colors[theme][0];
    const qr=url?(await import("../christmas/vendor/qrcodegen.js")).default.QrCode:null;
    await image.decode();
    canvas.width=1080;canvas.height=1440;
    const c=canvas.getContext("2d");
    function text(s,x,y,size,fill=ink,max=940,weight=850,align="left",face='"PingFang SC","Microsoft YaHei",sans-serif'){
      c.fillStyle=fill;c.font=weight+" "+size+"px "+face;c.textAlign=align;
      c.fillText(s,x,y,max);
    }
    function rect(x,y,w,h,r,fill) {
      c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
    }
    const seam=985;
    const shape=new Path2D();
    shape.roundRect(6,6,1068,1428,42);
    c.save();c.clip(shape);
    c.fillStyle=color;c.fillRect(0,0,1080,seam);
    c.fillStyle=cream;c.fillRect(0,seam,1080,1440-seam);
    let seed=18482;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(let n=0;n<43000;n++){
      c.fillStyle=n%2?"#23024616":"#ffffff18";
      c.fillRect(random()*1080,random()*1440,1+random()*2,1+random()*2);
    }
    rect(58,47,290,75,42,yellow);
    text("✷  跨年邀请函",203,99,39,ink,268,850,"center");
    text(year+"  →  "+(year+1),1012,102,46,cream,540,900,"right","Arial");
    text("初印象",58,293,133,cream,414);
    text("现印象",610,293,133,yellow,414);
    c.save();c.translate(535,245);c.rotate(-.19);
    text("VS",0,18,70,"#ffa1c7",112,950,"center","Arial");c.restore();
    text("从初见到现在，我在你眼里变了吗？",540,390,51,cream,962,720,"center");
    c.drawImage(image,0,399,1080,610);
    for(const [x,y,rotation,title] of [[321,513,-9,"刚认识我"],[762,477,9,"熟了以后"]]){
      c.save();c.translate(x,399+y);c.rotate(rotation*Math.PI/180);
      text(title,0,12,44,ink,340,900,"center");c.restore();
    }
    c.strokeStyle=ink;c.lineWidth=6;c.setLineDash([18,14]);c.beginPath();c.moveTo(30,seam);c.lineTo(1050,seam);c.stroke();c.setLineDash([]);
    if(qr){
      const code=qr.encodeText(url,qr.Ecc.MEDIUM);
      const pitch=Math.floor(318/(code.size+8));
      const left=Math.floor(856-code.size*pitch/2),top=Math.floor(1191-code.size*pitch/2);
      rect(697,1032,318,318,12,"white");
      c.fillStyle="#0c0915";
      for(let y=0;y<code.size;y++)for(let x=0;x<code.size;x++)if(code.getModule(x,y))c.fillRect(left+x*pitch,top+y*pitch,pitch,pitch);
      text(name?name+" 的印象簿":"跨年夜，来互填！",64,1127,66,ink,598);
      text(name?"扫码写给我，换我写给你。":"扫码写下你眼里的我。",64,1225,46,color,592,800);
      text(name?"只有我能看到你的留言":"存成卡片，私信发给我吧！",64,1311,38,ink,594,600);
    }else{
      text("初印象",72,1094,43,color);
      text("现印象",580,1094,43,color);
      text("话少，好像有点",72,1180,53,ink,433);
      text("不好接近。",72,1254,53,ink,433);
      text("群聊 99+，",580,1180,53,ink,433);
      text("有 98 条是你。",580,1254,53,ink,433);
      c.fillStyle=ink;c.fillRect(535,1055,3,227);
    }
    c.fillStyle=ink;c.fillRect(66,1357,948,3);
    text("枝间  /  BRANCHES",66,1410,31,ink,465,800);
    text(url?"长按识别二维码  ↗":"年末印象簿     ✷     12.31",1010,1410,32,color,510,800,"right");
    c.restore();c.lineWidth=11;c.strokeStyle=ink;c.stroke(shape);
    for(const x of [6,1074]){
      c.save();c.clip(shape);c.beginPath();c.arc(x,seam,32,0,2*Math.PI);
      c.globalCompositeOperation="destination-out";c.fill();c.globalCompositeOperation="source-over";c.stroke();c.restore();
    }
    if (url) {
      c.globalCompositeOperation="destination-over";
      c.fillStyle="#eeeaff";
      c.fillRect(0,0,1080,1440);
    }
    return canvas;
  }
  return {buttons,bind,paint};
})();
