// Only public invitation details appear on the poster.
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

    const occasion=grad?year+" 届  ·  毕业季":year+".12.31  ·  跨年夜";
    const invitation=grad?name+" 邀你写毕业册":name?name+" 邀你互写印象":"今晚，来互写印象吧";
    line("✦   "+occasion+"   ✦",540,147,47,red,860);
    line(invitation,540,231,53,ink,864);
    line("初印象",291,374,116,blue,360);
    line("VS",540,352,71,"#976f42",113,"center","Georgia,serif");
    line("现印象",789,374,116,red,360);
    c.save();c.globalCompositeOperation="multiply";c.filter="brightness(1.075)";
    c.drawImage(img,162,410,756,504);c.restore();
    c.beginPath();c.setLineDash([10,16]);c.lineWidth=3;c.strokeStyle="#d1bfa2";
    c.moveTo(109,950);c.lineTo(971,950);c.stroke();
    line("扫码写下你对我的",334,1089,55,blue,456);
    line("初印象和现印象",334,1183,65,blue,464);
    line("也邀请我写给你吧！",334,1280,48,red,456);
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
