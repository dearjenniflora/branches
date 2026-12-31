// Only the public invitation and fixed examples appear on the poster.
const ticket=(()=>{
  async function paint(canvas,year,name,url,grad=false){
    const img=new Image();
    img.src=grad?"graduation.jpg":"friends.jpg";
    const [lib]=await Promise.all([import("../christmas/vendor/qrcodegen.js"),img.decode()]);
    const qr=lib.default.QrCode,code=qr.encodeText(url,qr.Ecc.MEDIUM);
    const [background,blue,ink,red]=grad
      ?["#dcefe5","#276754","#22483f","#a34827"]
      :["#dceafa","#325b94","#263f61","#b54a3c"];
    canvas.width=1080;canvas.height=1440;
    const c=canvas.getContext("2d");
    function box(x,y,w,h,r,color){
      c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
    }
    function line(s,x,y,size,color=ink,max=900,align="center",face='"Songti SC","STSong","Noto Serif SC",serif'){
      c.font="bold "+size+"px "+face;
      c.fillStyle=color;c.textAlign=align;c.fillText(s,x,y,max);
    }
    box(0,0,1080,1440,0,background);
    for(let i=0;i<1440;i+=52){
      box(i,0,2,1440,0,"#ffffff88");box(0,i,1080,2,0,"#ffffff88");
    }
    box(43,47,994,1354,46,blue);
    box(55,72,970,1309,36,"#fffdf8");
    box(55,62,970,1309,36,"#d6ccbc");
    box(55,58,970,1308,36,"#fffbf2");

    const invitation=name?name+" 邀你互写印象":"跨年夜，来互写印象吧";
    line("✦  "+invitation+"  ✦",540,164,52,ink,863);
    line("初印象",302,321,118,blue,370);
    line("现印象",778,321,118,red,370);
    c.lineCap="round";c.lineJoin="round";c.strokeStyle="#a5855e";c.lineWidth=8;
    c.stroke(new Path2D("M499 275 Q532 265 579 273 M555 250 L582 273 L553 295"));
    function quote(x,fill,text,lines){
      box(x-207,375,414,181,24,fill);
      c.fillStyle=fill;
      c.beginPath();c.moveTo(x-18,551);c.lineTo(x+18,551);
      c.lineTo(x+(x<540?25:-25),584);c.fill();
      line(lines[0],x,446,48,text,379);
      line(lines[1],x,513,48,text,379);
    }
    quote(308,grad?"#e2f1e5":"#e3eefb",blue,grad?["“开学那天，","你好安静。”"]:["“看着好高冷，","不太敢搭话。”"]);
    quote(772,grad?"#ffebcd":"#ffe6dc",red,grad?["“当了同桌，","天天聊到放学！”"]:["“群聊 99+，","98 条都是你！”"]);
    c.save();c.globalCompositeOperation="multiply";c.filter="brightness(1.075)";
    c.drawImage(img,287,589,506,337);c.restore();
    c.beginPath();c.setLineDash([10,16]);c.lineWidth=3;c.strokeStyle="#d1bfa2";
    c.moveTo(109,950);c.lineTo(971,950);c.stroke();
    line(name?"扫码写给我":"扫码写两句",109,1075,72,blue,476,"left");
    line(name?(grad?"还可以留一句毕业赠言。":"从初见到现在，我变了吗？"):"写好后保存成卡片，",109,1167,40,ink,476,"left");
    line(name?"你的留言只有我能看到。":"再私信发给我吧。",109,1232,40,ink,476,"left");
    line("枝 间   ·   "+year+(grad?" 届毕业纪念册":" 年末印象簿"),109,1323,31,red,476,"left");
    const pitch=Math.min(8,Math.floor(392/(code.size+8)));
    // Align the standard QR grid to whole modules at 1/2 and 3/8 scale.
    const left=Math.round(796-code.size*pitch/2),top=Math.round(1156-code.size*pitch/2);
    box(600,960,392,392,14,"white");c.fillStyle="#142033";
    for(let y=0;y<code.size;y++)for(let x=0;x<code.size;x++)
      if(code.getModule(x,y))c.fillRect(left+x*pitch,top+y*pitch,pitch,pitch);
    return canvas;
  }
  return {paint};
})();
