// Export only the received cards, never the sender's invitation ID or a credential.
const impressionLabels={first:"初印象",now:"现印象",wish:"毕业赠言"};
function selectedKeys(mode) {
  return mode==="both"?["first","now"]:[mode];
}
function csvFile(cards,hide,mode,graduation) {
  const keys=selectedKeys(mode);
  if(graduation && mode==="both") keys.push("wish");
  function cell(x) {
    const value=String(x);
    return '"'+(/^[\s\u200B]*[=+@\-＝＋＠－]/u.test(value)?"'":"")+value.replaceAll('"','""')+'"';
  }
  const rows=[["朋友",...keys.map(k=>impressionLabels[k]),"互填状态","收到时间（北京时间）"],
    ...cards.map((c,i)=>[hide?"朋友 "+(i+1):c.name,...keys.map(k=>c[k]),c.replied?"已互填":"待回填",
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
const exportFont='36px "PingFang SC", sans-serif';
function layoutCards(cards,mode) {
  const keys=selectedKeys(mode);
  const width=keys.length===2?430:916;
  const ctx=document.createElement("canvas").getContext("2d");
  ctx.font=exportFont;
  const segmenter=Intl.Segmenter && new Intl.Segmenter("zh",{granularity:"grapheme"});
  function wrap(text,limitWidth=width) {
    const lines=[];
    for (const paragraph of text.replace(/\n{3,}/g,"\n\n").split("\n")) {
      const chars=segmenter?Array.from(segmenter.segment(paragraph),t=>t.segment):Array.from(paragraph);
      if (!chars.length) lines.push("");
      const closing=/^[，。、！？；：”’）》】…,.!?;:)]/u;
      const opening=/^[“‘（《【(]/u;
      for (let start=0;start<chars.length;) {
        let end=start+1;
        while (end<chars.length && ctx.measureText(chars.slice(start,end+1).join("")).width<=limitWidth) end++;
        // Move a whole punctuation cluster with its preceding word, including e.g. ？”
        if (end<chars.length) {
          const limit=end;
          while (end>start+1 && (closing.test(chars[end]) || opening.test(chars[end-1]))) end--;
          if (end===start+1 && closing.test(chars[end])) end=limit;
        }
        lines.push(chars.slice(start,end).join(""));
        start=end;
      }
    }
    return lines;
  }
  const pages=[];
  for (const [i,c] of cards.entries()) {
    const columns=keys.map(key=>({key,lines:wrap(c[key])}));
    const wish=mode==="both" && c.wish?wrap(c.wish,875):[];
    const top=233+Math.max(...columns.map(col=>col.lines.length))*56;
    const height=top+(wish.length?96+wish.length*56:0);
    let page=pages.at(-1);
    if (!page || page.height+height>5400) {
      page={height:425,entries:[]};
      pages.push(page);
    }
    page.entries.push({i,name:c.name,columns,height,width,wish,top});
    page.height+=height;
  }
  return pages;
}
async function paintPage(book,pages,n,hide) {
  const page=pages[n],canvas=document.createElement("canvas");
  canvas.width=1080;canvas.height=page.height;
  const ctx=canvas.getContext("2d");
  const grad=isGrad(book);
  const blue=grad?"#276754":"#4634d4",ink=grad?"#22483f":"#211932",red=grad?"#a34827":"#aa1c52";
  function type(text,x,y,font,color=ink,width=940) {
    ctx.fillStyle=color;ctx.font=font;ctx.fillText(text,x,y,width);
  }
  function box(x,y,w,h,r,color) {
    ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
  }
  box(0,0,1080,page.height,0,grad?"#d8ecdc":"#dcd4ff");
  box(25,25,1030,page.height-50,30,"#fffbf2");
  const direct=book.kind==="postcard";
  const img=document.querySelector(direct?".cover img":".summary img");
  try {
    await img.decode();
    ctx.save();
    if (grad) {
      ctx.filter="brightness(1.075)";
      ctx.globalCompositeOperation="multiply";
      ctx.drawImage(img,638,63,365,243);
    } else ctx.drawImage(img,618,76,390,220);
    ctx.restore();
  } catch { /* Keep the text export available without the illustration. */ }
  type("✦  "+book.year+(grad?" 届":"")+"    /    枝 间",82,113,"bold 31px serif",red);
  type(direct?"跨年印象卡":bookName(book),78,200,grad?'bold 76px "Songti SC",serif':'bold 76px sans-serif');
  type(direct?"从初见到现在，我眼里的你":book.name+"收到的印象",82,269,'36px "PingFang SC",sans-serif',blue,524);
  let y=330;
  for (const entry of page.entries) {
    box(72,y,930,2,1,"#d1d7dd");
    if (pages.length===1 && page.entries.length===1) type("来自",82,y+74,"bold 36px sans-serif",red);
    else type(String(entry.i+1).padStart(2,"0"),82,y+76,"italic 42px Georgia",red);
    type(hide?"一位朋友":entry.name,195,y+76,'bold 42px "PingFang SC",sans-serif',ink,789);
    if(entry.columns.length===2) {
      ctx.save();
      ctx.setLineDash([9,9]);
      ctx.strokeStyle="#d5cdbe";ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(540,y+110);ctx.lineTo(540,y+entry.top-48);ctx.stroke();
      ctx.restore();
    }
    for (const [index,{key,lines}] of entry.columns.entries()) {
      const x=index===0?82:568;
      const first=key==="first";
      box(x,y+107,127,55,10,grad?(first?"#dfefdc":"#ffe7c2"):(first?"#e0d9ff":"#ffe0eb"));
      type(impressionLabels[key],x+17,y+146,"bold 31px sans-serif",first?blue:red);
      for (const [row,line] of lines.entries()) {
        type(line,x,y+218+row*56,exportFont,ink,entry.width);
      }
    }
    if (entry.wish.length) {
      const top=y+entry.top-14;
      box(80,top,922,entry.wish.length*56+73,14,"#fbf2d9");
      type("毕业赠言",105,top+48,"bold 31px sans-serif","#865b1c");
      entry.wish.forEach((line,i)=>type(line,105,top+103+i*56,exportFont,ink,875));
    }
    y+=entry.height;
  }
  type("BRANCHES     ·     "+book.year,80,y+30,"26px Georgia",blue);
  if(pages.length>1) type((n+1)+"  /  "+pages.length,887,y+30,"29px Georgia",blue);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
    canvas.width=canvas.height=0;
    if (blob) resolve(blob); else reject(Error("图片生成失败，请改用表格。"));
  },"image/png"));
}
function showExports(book,cards,initial="all") {
  const grad=isGrad(book);
  pop(grad?"导出毕业册":"导出印象",`<div class="export-settings">
    <label>选择朋友
      <select class="export-scope" id="scope">
        <option value="all">全部朋友（${cards.length} 位）</option>
        ${cards.map((c,i)=>`<option value="${c.id}">${i+1}. ${esc(c.name)} · ${date(c.created_at)}</option>`).join("")}
      </select>
    </label>
    <fieldset class="export-modes"><legend>选择内容</legend>
      <button data-mode="both">${grad?"完整毕业册":"两栏对照"}</button>
      <button data-mode="first">仅初印象</button>
      <button data-mode="now">仅现印象</button>
    </fieldset>
    ${grad?'<p class="hint">完整毕业册包含两栏印象和同学写下的毕业赠言。</p>':""}
    <label><input type="checkbox"> 隐藏朋友昵称</label>
    <button class="primary" id="png"></button>
    <button class="primary" id="zip" hidden>打包下载全部长图</button>
    <button class="outline" id="csv">下载表格（CSV）</button>
    <button id="byFriend">每位朋友一张图，打包下载 ↓</button>
    <p class="hint">仅供自己收藏。公开分享前，请征得朋友同意。</p>
  </div><div id="pictures"></div>`);
  const get=selector=>modal.querySelector(selector);
  const scope=get("#scope"),check=get("input"),pictures=get("#pictures");
  const png=get("#png"),zip=get("#zip"),individual=get("#byFriend");
  const modes=modal.querySelectorAll("[data-mode]");
  let mode="both",url,pages,selected;
  scope.value=initial;
  function title() {
    const who=scope.value==="all"?"全部朋友":check.checked?"一位朋友":
      selected[0].name.replace(/[\\/:*?"<>|]/g,"_");
    return [book.year+(grad?"届":"")+bookName(book),who,impressionLabels[mode]||(grad?"含赠言":"两栏对照")].join("-");
  }
  function reset() {
    if (url) URL.revokeObjectURL(url);
    pictures.replaceChildren();
    png.hidden=false;
  }
  function update() {
    reset();
    selected=scope.value==="all"?cards:cards.filter(c=>String(c.id)===scope.value);
    pages=layoutCards(selected,mode);
    for (const btn of modes) btn.setAttribute("aria-pressed",String(btn.dataset.mode===mode));
    individual.hidden=selected.length<2;
    zip.hidden=pages.length===1;
    png.textContent=pages.length>1?"逐张预览（"+pages.length+" 张）":selected.length===1?"生成纪念卡":"生成纪念长图";
    png.className=pages.length>1?"outline":"primary";
  }
  modal.addEventListener("close",reset,{once:true});
  scope.onchange=update;
  for (const btn of modes) btn.onclick=()=>{mode=btn.dataset.mode;update();};
  check.onchange=reset;
  get("#csv").onclick=()=>downloadFile(csvFile(selected,check.checked,mode,grad),title()+".csv");
  async function saveZip(button,perFriend) {
    reset();
    const settings=get(".export-settings");
    const original=button.textContent,hidden=check.checked;
    const count=perFriend?selected.length:pages.length;
    settings.inert=true;
    try {
      const blob=await imageZip(count,i=>{
        if (!modal.open || !button.isConnected) throw Error("已取消");
        button.textContent="正在生成 "+(i+1)+" / "+count;
        return perFriend?paintPage(book,layoutCards([selected[i]],mode),0,hidden):
          paintPage(book,pages,i,hidden);
      });
      if (modal.open && button.isConnected) downloadFile(blob,title()+(perFriend?"-每人一张":"")+".zip");
    } catch(e) {pictures.textContent=e.message;}
    finally {button.textContent=original;settings.inert=false;}
  }
  zip.onclick=()=>saveZip(zip,false);
  individual.onclick=()=>saveZip(individual,true);
  async function show(n) {
    png.hidden=true;
    const status=document.createElement("p");
    status.textContent="正在排版…";pictures.replaceChildren(status);
    try {
      const blob=await paintPage(book,pages,n,check.checked);
      if (!status.isConnected || !modal.open) return;
      if (url) URL.revokeObjectURL(url);
      url=URL.createObjectURL(blob);
      pictures.innerHTML=`<p class="hint">第 ${n+1} / ${pages.length} 张 · 可长按图片保存</p>
        <div class="actions"><button class="outline" ${n?"":"disabled"}>上一张</button>
        <a class="primary" href="${url}">保存图片</a>
        <button class="outline" ${n+1===pages.length?"disabled":""}>下一张</button></div>
        <img alt="导出的印象" src="${url}">`;
      pictures.querySelector("a").download=title()+(pages.length>1?"-"+(n+1):"")+".png";
      const [prev,next]=pictures.querySelectorAll("button");
      prev.onclick=()=>show(n-1);next.onclick=()=>show(n+1);
      if(pages.length===1)prev.hidden=next.hidden=true;
      pictures.scrollIntoView({block:"nearest"});
    } catch(e) {if(status.isConnected){status.textContent=e.message;png.hidden=false;}}
  }
  png.onclick=()=>show(0);
  update();
}
