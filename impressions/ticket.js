// The downloadable insert uses the same illustration and paper as the book cover.
const ticket=(()=>{
  const colors=[["#dceafa","#325b94"],["#f9e1e0","#9e4548"],["#dcefe5","#2a675a"]];
  async function paint(canvas,year,name,url,theme=0){
    const img=new Image();
    img.src="friends.jpg";
    const [lib]=await Promise.all([import("../christmas/vendor/qrcodegen.js"),img.decode()]);
    const qr=lib.default.QrCode,code=qr.encodeText(url,qr.Ecc.MEDIUM);
    const [background,blue]=colors[theme],ink="#263f61",red="#b54a3c";
    canvas.width=1080;canvas.height=1440;
    const c=canvas.getContext("2d");
    function box(x,y,w,h,r,color){
      c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
    }
    function line(s,x,y,size,color=ink,max=900,align="center"){
      c.font='bold '+size+'px "Songti SC","STSong","Noto Serif SC",serif';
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
    line("✦     "+year+"    →    "+(year+1)+"     ✦",540,162,46,red);
    line("年末印象簿",540,311,132,blue);
    c.strokeStyle="#ef8165";c.lineWidth=9;c.lineCap="round";
    c.stroke(new Path2D("M485 340Q672 310 856 336"));
    c.save();c.globalCompositeOperation="multiply";c.filter="brightness(1.075)";
    c.drawImage(img,166,365,748,499);c.restore();
    line("从初见到现在，我在你眼里变了吗？",540,931,48);
    c.beginPath();c.setLineDash([10,16]);c.lineWidth=3;c.strokeStyle="#d1bfa2";
    c.moveTo(109,987);c.lineTo(971,987);c.stroke();
    line(name?name+" 的跨年邀请":"跨年夜，来互填吧",113,1100,61,blue,526,"left");
    line(name?"扫码写给我，我也回填给你。":"扫码写下初印象和现印象，",113,1189,39,ink,523,"left");
    line(name?"只有我能看到你的留言。":"存成卡片，私信发给我吧。",113,1251,39,ink,522,"left");
    line("枝 间    ·    B R A N C H E S",113,1321,25,red,480,"left");
    const pitch=Math.floor(300/(code.size+8));
    const left=Math.round(826-code.size*pitch/2),top=Math.round(1180-code.size*pitch/2);
    box(676,1030,300,300,10,"white");c.fillStyle="#142033";
    for(let y=0;y<code.size;y++)for(let x=0;x<code.size;x++)
      if(code.getModule(x,y))c.fillRect(left+x*pitch,top+y*pitch,pitch,pitch);
    return canvas;
  }
  return {paint};
})();
