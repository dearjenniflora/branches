// Export only the received cards, never the sender's invitation ID or a credential.
function csvFile(cards,hide) {
  function cell(x) {
    const value=String(x);
    return '"'+(/^[\s\u200B]*[=+@\-＝＋＠－]/u.test(value)?"'":"")+value.replaceAll('"','""')+'"';
  }
  const rows=[["朋友","初印象","现印象","互填状态","收到时间（北京时间）"],
    ...cards.map((c,i)=>[hide?"朋友 "+(i+1):c.name,c.first,c.now,c.replied?"已互填":"待回填",
      new Date(Date.parse(c.created_at.replace(" ","T")+"Z")+8*3600000).toISOString().slice(0,19).replace("T"," ")])];
  return new Blob(["\ufeff"+rows.map(row=>row.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
}
function downloadFile(blob,name) {
  const link=document.createElement("a");
  link.href=URL.createObjectURL(blob);
  link.download=name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
function layoutCards(cards) {
  const ctx=document.createElement("canvas").getContext("2d");
  ctx.font='36px "PingFang SC", sans-serif';
  const segmenter=Intl.Segmenter && new Intl.Segmenter("zh",{granularity:"grapheme"});
  function wrap(text) {
    const lines=[];
    for (const paragraph of text.replace(/\n{3,}/g,"\n\n").split("\n")) {
      let line="";
      for (const token of segmenter?segmenter.segment(paragraph):paragraph) {
        const char=token.segment||token;
        if (line && ctx.measureText(line+char).width>770) {lines.push(line);line="";}
        line+=char;
      }
      lines.push(line);
    }
    return lines;
  }
  const pages=[];
  for (const [i,c] of cards.entries()) {
    const first=wrap(c.first),now=wrap(c.now);
    const height=185+(first.length+now.length)*58;
    let page=pages.at(-1);
    if (!page || page.height+height>5400) {
      page={height:425,entries:[]};
      pages.push(page);
    }
    page.entries.push({i,name:c.name,first,now,height});
    page.height+=height;
  }
  return pages;
}
async function paintPage(book,pages,n,hide) {
  const page=pages[n],canvas=document.createElement("canvas");
  canvas.width=1080;canvas.height=page.height;
  const ctx=canvas.getContext("2d");
  const blue="#315b91",ink="#263f61",red="#b44c40";
  function type(text,x,y,font,color=ink,width=940) {
    ctx.fillStyle=color;ctx.font=font;ctx.fillText(text,x,y,width);
  }
  function box(x,y,w,h,r,color) {
    ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
  }
  box(0,0,1080,page.height,0,"#d4e5f8");
  box(25,25,1030,page.height-50,30,"#fffbf2");
  const img=document.querySelector(".summary img");
  try {
    await img.decode();
    ctx.save();
    ctx.filter="brightness(1.075)";
    ctx.globalCompositeOperation="multiply";
    ctx.drawImage(img,638,63,365,243);
    ctx.restore();
  } catch { /* Keep the text export available without the illustration. */ }
  type("✦  "+book.year+"    /    枝 间",82,113,"bold 31px serif",red);
  type("年末印象簿",78,200,'bold 76px "Songti SC",serif');
  type(book.name+" 收到的印象",82,269,'36px "PingFang SC",sans-serif',blue,524);
  let y=330;
  for (const entry of page.entries) {
    box(72,y,930,2,1,"#d1d7dd");
    type(String(entry.i+1).padStart(2,"0"),82,y+76,"italic 42px Georgia",red);
    type(hide?"一位朋友":entry.name,195,y+76,'bold 42px "PingFang SC",sans-serif',ink,789);
    let top=y+149;
    for (const [label,lines,color,bg] of [["初印象",entry.first,blue,"#dbe9fa"],["现印象",entry.now,red,"#ffe2d9"]]) {
      box(77,top-41,119,55,10,bg);
      type(label,91,top,"bold 30px sans-serif",color);
      for(const line of lines) {
        type(line,221,top,'36px "PingFang SC", sans-serif',ink,775);
        top+=58;
      }
      top+=20;
    }
    y+=entry.height;
  }
  type("BRANCHES     ·     "+book.year,80,y+30,"26px Georgia",blue);
  type((n+1)+"  /  "+pages.length,887,y+30,"29px Georgia",blue);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
    canvas.width=canvas.height=0;
    if (blob) resolve(blob); else reject(Error("图片生成失败，请改用表格。"));
  },"image/png"));
}
function showExports(book,cards) {
  const title=book.year+"年末印象簿";
  pop("导出全部印象",`<p>共 ${cards.length} 份，包含每位朋友写给你的初印象和现印象。</p>
    <label><input type="checkbox" style="display:inline;width:auto"> 隐藏朋友昵称</label>
    <button class="outline" id="csv">下载全部表格（CSV）</button>
    <button class="primary" id="zip" hidden>打包下载全部长图</button>
    <button class="primary" id="png">生成纪念长图</button>
    <p class="hint">仅供自己收藏。公开分享前，请征得朋友同意。</p>
    <div id="pictures"></div>`);
  const check=modal.querySelector("input"),pictures=modal.querySelector("#pictures"),png=modal.querySelector("#png");
  let url;
  function reset() {
    if (url) URL.revokeObjectURL(url);
    pictures.replaceChildren();
    png.hidden=false;
  }
  modal.addEventListener("close",reset,{once:true});
  check.onchange=reset;
  modal.querySelector("#csv").onclick=()=>downloadFile(csvFile(cards,check.checked),title+".csv");
  const pages=layoutCards(cards);
  const zip=modal.querySelector("#zip");
  if (pages.length>1) {
    zip.hidden=false;
    png.textContent="逐张预览";
    png.className="outline";
    zip.onclick=async()=>{
      const hide=check.checked;
      zip.disabled=check.disabled=true;
      try {
        const blob=await imageZip(pages.length,i=>{
          if (!modal.open || !zip.isConnected) throw Error("已取消");
          zip.textContent="正在生成 "+(i+1)+" / "+pages.length;
          return paintPage(book,pages,i,hide);
        });
        if (modal.open && zip.isConnected) downloadFile(blob,title+".zip");
        zip.textContent="再次下载全部长图";
      } catch(e) {zip.textContent=e.message;}
      finally {zip.disabled=check.disabled=false;}
    };
  }
  png.onclick=async()=>{
    png.hidden=true;
    async function show(n) {
      const status=document.createElement("p");
      status.textContent="正在排版…";pictures.replaceChildren(status);
      try {
        const blob=await paintPage(book,pages,n,check.checked);
        if (!status.isConnected || !modal.open) return;
        if (url) URL.revokeObjectURL(url);
        url=URL.createObjectURL(blob);
        pictures.innerHTML=`<p class="hint">第 ${n+1} / ${pages.length} 张 · 可长按图片保存</p>
          <div class="actions"><button class="outline" ${n?"":"disabled"}>上一张</button>
          <a class="primary" href="${url}" download="${title}-${n+1}.png">保存图片</a>
          <button class="outline" ${n+1===pages.length?"disabled":""}>下一张</button></div>
          <img alt="印象簿长图" src="${url}">`;
        const [prev,next]=pictures.querySelectorAll("button");
        prev.onclick=()=>show(n-1);next.onclick=()=>show(n+1);
        if(pages.length===1)prev.hidden=next.hidden=true;
        modal.scrollTop=0;
      } catch(e) {status.textContent=e.message;png.hidden=false;}
    }
    await show(0);
  };
}
