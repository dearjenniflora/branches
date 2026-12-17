import qr from "../christmas/vendor/qrcodegen.js";
export async function poster(school){
  const dialog=document.querySelector("dialog");
  const load=async src=>{const im=new Image();im.src=src;await im.decode();return im};
  const current=location.hash;
  const [art,logo]=await Promise.all([load("forest.webp"),load("../assets/branches.svg")]);
  if(location.hash!==current)return;
  const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
  canvas.width=1080;canvas.height=1540;
  const pine="#193d2c",muted="#6f5736",paper="#fffbed";
  ctx.fillStyle=paper;ctx.fillRect(0,0,1080,1540);
  function text(value,x,y,size,color=pine,bold=false,max=960,font='"Songti SC",serif'){
    ctx.fillStyle=color;ctx.font=(bold?"bold ":"")+size+"px "+font;ctx.textAlign="center";ctx.fillText(value,x,y,max)
  }
  ctx.drawImage(logo,50,30,70,79);
  text("枝 间",179,76,39,"#263f4c",true,104);text("B R A N C H E S",179,101,14,"#263f4c",false,104,"sans-serif");
  text("人类经验保留地",882,86,32,muted);
  ctx.drawImage(art,0,134,1080,608);
  const title=school.title;
  if(title.length>15){
    const split=Math.ceil(title.length/2);
    text(title.slice(0,split),540,822,50,pine,true);
    text(title.slice(split),540,889,50,pine,true);
  }else text(title,540,865,68,pine,true);
  text(school.id?"校园经验库":"分享校园经验，问问本校同学",540,980,54,pine,true);
  ctx.strokeStyle="#b9b69d";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(70,1052);ctx.lineTo(1010,1052);ctx.stroke();
  text("学校周边有什么好吃的？",346,1155,38);
  text("哪里适合一个人练歌？",346,1224,38);
  text("哪栋楼的洗手间最干净？",346,1293,38);
  text("有些事，学校不会写进《入学手册》。",346,1401,32,muted);
  text("但你知道。",346,1461,32,muted);
  const hash=school.id?"#school/"+school.id:"#campus";
  const code=qr.QrCode.encodeText(new URL(hash,location.href).href,qr.QrCode.Ecc.MEDIUM);
  const cell=Math.floor(345/(code.size+8)),start=850-Math.floor(code.size*cell/2);
  ctx.fillStyle=pine;
  for(let x=0;x<code.size;x++)for(let y=0;y<code.size;y++)if(code.getModule(x,y))ctx.fillRect(start+x*cell,1260-Math.floor(code.size*cell/2)+y*cell,cell,cell);
  text("扫码进入校园经验库",850,1470,26,pine);
  dialog.innerHTML='<h2 id="dialogTitle">邀请同学分享经验</h2><img alt="校园邀请海报" id="posterImage"><small>可以长按图片保存，扫码直达本校</small><div class="row end"><a class="btn primary" download="校园经验库邀请.png">保存海报</a><button class="btn">关闭</button></div>';
  const url=canvas.toDataURL("image/png");
  if(!school.id)dialog.querySelector("small").textContent="可以长按图片保存，扫码即可寻找自己的学校";
  dialog.querySelector("img").src=dialog.querySelector("a").href=url;
  dialog.querySelector("button").onclick=()=>dialog.close();dialog.showModal();
}
