const api = impressionClient;
const root = document.querySelector("main"), modal = document.querySelector("dialog");
const year = new Date(Date.now()+8*3600000).getUTCFullYear();
const esc = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const date = s => new Date(s.replace(" ","T")+"Z").toLocaleDateString("zh-CN",{month:"long",day:"numeric"});
const cohort=year+(new Date(Date.now()+8*3600000).getUTCMonth()>=8?1:0);
const isGrad=book=>book.kind==="graduation";
const bookName=book=>isGrad(book)?"毕业纪念册":"年末印象簿";
const shortName=book=>isGrad(book)?"毕业册":"印象簿";
const art=grad=>grad?'<img class="cats" src="graduation.jpg" alt="两只戴着学士帽的小猫在毕业册上签名">':cats;
function setScene(grad,switchable=true) {
  document.body.classList.toggle("graduation",grad);
  document.title=(grad?"毕业纪念册":"年末印象簿")+" · 枝间";
  document.querySelector('meta[name=theme-color]').content=grad?"#e1efe2":"#eeeaff";
  const picker=document.querySelector(".editions");
  picker.hidden=!switchable;
  picker.querySelectorAll("a").forEach((a,i)=>a.setAttribute("aria-current",!!i===grad?"page":"false"));
}
const cats = '<img class="cats" src="snapshots.svg" alt="初见时害羞，熟悉后戴着墨镜开派对的小猫">';
const nickname = '<label class="nickname">你的昵称<input required maxlength="16" name="name" autocomplete="nickname" placeholder="朋友们怎么称呼你？"></label>';
const demo = [
  ["小A","总戴着耳机坐在最后一排，感觉很难搭话。","现在我一戴耳机，你就凑过来问：“分我一只？”"],
  ["小B","以为你是那种出门会把行程精确到分钟的人。","原来会跟我一起坐反方向的车，然后笑着说：“去看看终点站吧！”"],
  ["小C","开学那天你帮我搬箱子，我想，这个人好热心。","三年了，每次我说搬家，你还是第一个问我：“周几？”"]
].map(([name,first,now],i)=>({name,first,now,created_at:year+"-12-"+(15-i)+" 04:00:00",replied:i!==1,id:i}));
const classmates=[
  ["小A","开学那天你一个人坐在窗边，我以为你不爱说话。","后来咱俩当了同桌，老师天天提醒我们少聊两句。","下次见面，还给你留靠窗的座位。"],
  ["小B","运动会上你跑最后一棒，看着特别酷。","原来你跑得最快的时候，是下课冲去小卖部。","等你回来，我请你喝校门口的冰豆奶！"],
  ["小C","第一次分组，你说自己不太会拍照。","翻遍这几年的相册，最喜欢的照片都是你拍的。","下次把相机交给我，换我给你拍。"]
].map(([name,first,now,wish],i)=>({name,first,now,wish,created_at:cohort+"-06-"+(20-i)+" 04:00:00",replied:i!==1,id:i}));
let version=0;
function note(text) {
  const toast=document.querySelector("#toast");
  toast.textContent=text;
  clearTimeout(note.timer);
  note.timer=setTimeout(()=>toast.textContent="",3000);
}
function pop(title,html) {
  modal.innerHTML='<button class="close" aria-label="关闭">×</button><h2 id="modalTitle">'+title+'</h2>'+html;
  modal.querySelector(".close").onclick=()=>modal.close();
  modal.showModal();
}
function storageHint(created=false,grad=false) {
  const u=api.account();
  if (u) return "已登录枝间账号 "+esc(u.username)+"，可跨设备查看。";
  if (!grad) return created?"访客印象簿仅在此浏览器可见，清除数据会失去访问权。":'访客只能用此浏览器查看，清除数据会失去访问权。<br>换设备查看请先<a href="../#account" target="_blank" rel="noopener">登录枝间 ↗</a>';
  if (created) return "这是访客"+(grad?"毕业册":"印象簿")+"，请用此浏览器在未登录时查看。<br>清除浏览器数据会失去访问权。";
  return '访客'+(grad?'毕业册':'印象簿')+'仅凭本浏览器找回，清除数据会失去访问权。<br>想换设备查看？请先<a href="../#account" target="_blank" rel="noopener">登录枝间 ↗</a>';
}
function cover(title="年末印象簿",y=year,sub="从初见到现在，我在你眼里变了吗？",grad=false) {
  return `<header class="cover"><div class="year">✦　${y}${grad?" 届":""}　✦</div>
    <h1>${title}</h1>${art(grad)}<p>${sub}</p></header>`;
}
function spread(left,right) {
  root.innerHTML=`<section class="spread">${left}<div class="rings" aria-hidden="true">${"<i></i>".repeat(9)}</div><div class="page">${right}</div></section>`;
}
function submit(handler) {
  const form=root.querySelector("form");
  form.onsubmit=async event=>{
    event.preventDefault();
    if (form.inert) return;
    const fields=Object.fromEntries(new FormData(form));
    if (Object.entries(fields).some(([k,x])=>k!=="wish"&&!x.trim())) return note("还有空白的地方，填好再送出吧。");
    const button=form.querySelector("button"), label=button.textContent;
    form.inert=true;
    button.textContent="正在保存…";
    try { await handler(fields); }
    catch (e) { note(e.message); }
    finally { form.inert=false; button.textContent=label; }
  };
}
function pair(card) {
  return `<div class="pair"><section><b>初印象</b><p>${esc(card.first)}</p></section>
    <section><b>现印象</b><p>${esc(card.now)}</p></section></div>`+
    (card.wish?`<div class="wish"><b>毕业赠言</b><p>${esc(card.wish)}</p></div>`:"");
}
function annualLanding(books) {
  const previous=books.map(b=>`<a href="#book/${b.id}">${b.year} 年印象簿 ↗</a>`).join("　");
  root.innerHTML=`<section class="party">
    <a href="#sample" class="preview" aria-label="翻看印象簿示例"><canvas width="1080" height="1440" role="img" aria-label="初印象和现印象跨年邀请函示例"></canvas></a>
    <div class="create">
      <h1>跨年夜，<br>来互写<mark>印象</mark>吧！</h1>
      <p class="lead">朋友扫码写给你，你也能回填给 TA。<br>每份都能单独保存，也能整本导出。</p>
      ${previous?'<div class="owned">翻开我的　'+previous+'</div>':""}
      ${ticket.buttons()}
      <form>${nickname}<button class="primary">生成我的邀请海报　↗</button></form>
      <p class="hint">${storageHint()}</p>
      <a class="sample" href="#sample">看看小A、小B、小C 写了什么 ↗</a>
    </div>
  </section>`;
  const canvas=root.querySelector("canvas");
  const preview=()=>ticket.paint(canvas,year).catch(()=>canvas.parentElement?.remove());
  ticket.bind(root,preview);
  preview();
  const v=version;
  submit(async fields=>{
    const {book}=await api.request("create",{...fields,year,kind:"annual"});
    if (version===v) location.hash="book/"+book.id+"/invite";
  });
}
function landing(books,grad) {
  setScene(grad);
  if (!grad) return annualLanding(books);
  const sample=classmates[0];
  const years=Array.from({length:year+9-1900},(_,i)=>year+8-i);
  const graduationForm=`<div class="class-form">${nickname.replace("朋友们怎么称呼你？","同学怎么叫你？")}
    <label>毕业年份<select name="year">${years.map(y=>`<option value="${y}" ${y===cohort?"selected":""}>${y} 届</option>`).join("")}</select></label></div>`;
  const previous=books.map(b=>`<a href="#book/${b.id}">${b.year} 届毕业册 ↗</a>`).join("　");
  spread(cover("毕业纪念册",cohort,"从开学那天，到毕业这天。",true),
    `<h2>给同学留一页</h2>
    <p class="lead">互填初印象和现印象，留一句毕业赠言。</p>
    ${previous?'<div class="owned">翻开我的　'+previous+'</div>':""}
    <a class="sample" href="#sample/graduation"><span>来自 ${sample.name} 的印象</span><small>翻看示例 ↗</small>${pair(sample)}</a>
    <form>${graduationForm}<button class="primary">邀请同学写毕业册　→</button></form>
    <p class="hint">${storageHint(false,grad)}</p>`);
  const select=root.querySelector("select");
  select.onchange=()=>{
    root.querySelector(".year").textContent="✦　"+select.value+" 届　✦";
    const known=books.find(b=>b.year===Number(select.value));
    const input=root.querySelector("input");
    input.disabled=!!known;
    input.value=known?.name || input.dataset.draft || "";
    root.querySelector("form button").textContent=known?"翻开我的毕业册　→":"邀请同学写毕业册　→";
  };
  root.querySelector("input").oninput=e=>e.target.dataset.draft=e.target.value;
  select.onchange();
  const v=version;
  submit(async fields=>{
    const y=Number(fields.year);
    const known=books.find(b=>b.year===y);
    if (known) {location.hash="book/"+known.id;return;}
    const {book}=await api.request("create",{...fields,year:y,kind:"graduation"});
    if (version===v) location.hash="book/"+book.id+"/invite";
  });
}
function poster(book,url,local) {
  pop("跨年邀请海报",`<div class="studio">
    <img alt="正在生成专属邀请海报…" width="1080" height="1440">
    ${ticket.buttons()}
    <a class="primary save" hidden download="${book.year}-跨年邀请.png">保存海报 ↓</a>
    <p class="hint">${local?"本机预览，二维码仅供本机测试":"也可以长按图片保存，朋友扫码就能写给你。"}</p>
    <div class="link-row"><input readonly aria-label="邀请链接" value="${esc(url)}"><button class="copy">复制链接</button></div>
    <button class="text share" hidden>分享链接 ↗</button>
  </div>`);
  const studio=modal.querySelector(".studio"),img=studio.querySelector("img"),save=studio.querySelector(".save");
  let seq=0;
  async function refresh(){
    const current=++seq;
    save.hidden=true;
    img.hidden=false;
    img.removeAttribute("src");
    try{
      const canvas=await ticket.paint(document.createElement("canvas"),book.year,book.name,url);
      if(current!==seq||!studio.isConnected)return;
      save.href=img.src=canvas.toDataURL("image/png");
      img.alt=book.name+"的跨年邀请海报";
      save.hidden=false;
    }catch{
      if(current!==seq)return;
      img.hidden=true;
      studio.querySelector(".hint").textContent="海报暂时无法生成，请复制下方链接邀请朋友。";
    }
  }
  ticket.bind(studio,refresh);
  refresh();
}
function invite(book) {
  const url=new URL("#write/"+book.id,location.href).href;
  const local=["localhost","127.0.0.1"].includes(location.hostname);
  const grad=isGrad(book);
  const message=grad?"从开学到毕业，我在你眼里变了吗？来我的 "+book.year+" 届毕业册留一页，我也可以回填给你。":"刚认识我的时候，你觉得我是个什么样的人？现在呢？写给我，我也可以回填给你。";
  if(!grad) poster(book,url,local);
  else pop("邀请同学写毕业册",`<p>${message}</p>
    <input readonly aria-label="邀请链接" value="${esc(url)}"><p class="hint">${local?"本机预览链接，请用本机另一浏览器或无痕窗口试填。":"链接显示你的昵称和届别，只有你能读到留言。"}</p>
    <button class="primary copy">复制邀请链接</button><button class="text share" hidden>分享给朋友 ↗</button>`);
  const input=modal.querySelector("input");
  input.onclick=()=>input.select();
  modal.querySelector(".copy").onclick=async()=>{
    try { await navigator.clipboard.writeText(url); modal.querySelector(".copy").textContent="已复制 ✓"; }
    catch { input.focus();input.select();modal.querySelector(".copy").textContent="请长按复制"; }
  };
  if (!local && navigator.share) {
    const share=modal.querySelector(".share");
    share.hidden=false;
    share.onclick=()=>navigator.share({title:book.name+"的"+bookName(book),text:message,url}).catch(()=>{});
  }
}
function field(key,title,tip) {
  return `<label><b>${title}</b><small>0 / 180</small><textarea required maxlength="180" name="${key}" placeholder="${tip}" rows="5"></textarea></label>`;
}
// A printed invitation without a recipient lets the writer send the card privately.
function postcard() {
  setScene(false,false);
  spread(cover("跨年印象卡",year,"从初见到现在，我在你眼里变了吗？"),
    `<h2>给邀请你的朋友写张卡</h2>
    <p class="lead">写完保存成图，私信发给对方。内容只在本机生成。</p>
    <form><div class="pair writing">${field("first","初印象","刚认识你时…")}${field("now","现印象","熟了才发现…")}</div>
    ${nickname}<button class="primary">生成印象卡　→</button></form>
    <a class="text" href="#">我也要邀请朋友互填 ↗</a>`);
  counters();
  const v=version;
  submit(async fields=>{
    const pages=layoutCards([fields],"both");
    const blob=await paintPage({kind:"postcard",year},pages,0,false);
    if (version!==v) return;
    const url=URL.createObjectURL(blob);
    pop("印象卡写好啦",`<img src="${url}" alt="你的跨年印象卡">
      <a class="primary" download="跨年印象卡.png" href="${url}">保存印象卡 ↓</a>
      <p class="hint">长按图片也能保存。记得私信发给邀请你的朋友哦！</p>
      <button class="text edit">返回修改</button>`);
    modal.querySelector(".edit").onclick=()=>modal.close();
    modal.addEventListener("close",()=>URL.revokeObjectURL(url),{once:true});
  });
}
function counters() {
  for (const input of root.querySelectorAll("textarea")) input.oninput=()=>input.previousElementSibling.textContent=input.value.length+" / 180";
}
function writeCard({mine,target,sent,received,allowed}) {
  const grad=isGrad(target),who=esc(target.name);
  setScene(grad,false);
  if (mine?.id===target.id) return location.replace("#book/"+mine.id);
  const back=mine?'<a class="text" href="#book/'+mine.id+'">回我的'+shortName(target)+' →</a>':'<a class="text" href="#'+(grad?"graduation":"")+'">我也要收集印象 →</a>';
  if (sent || !allowed) {
    spread(cover(bookName(target),target.year,grad?"毕业快乐，后会有期！":undefined,grad),'<h2>'+(sent?"已经写给 "+who+" 啦":who+" 暂停接收新印象了")+'</h2>'+back);
    return;
  }
  spread(cover(bookName(target),target.year,received?"这一次，换你写给我。":grad?"还记得我们第一次坐在同一间教室吗？":"刚认识我的那天，你还记得吗？",grad),
    `<h2>${received?"回填给":"写给"} ${who}</h2>
    <p class="lead">只有 ${who} 能查看和导出你的留言。</p>
    <form><div class="pair writing">${field("first","初印象",grad?"刚开学那会儿…":"刚认识你时…")}
    ${field("now","现印象",grad?"快毕业了，才发现…":"熟了才发现…")}</div>
    ${grad?'<label>毕业赠言（选填）<small>0 / 180</small><textarea name="wish" maxlength="180" rows="2" placeholder="毕业以后，我们约好…"></textarea></label>':""}
    ${mine?'<p>署名　<strong>'+esc(mine.name)+'</strong></p>':nickname}
    <button class="primary">${received?"送出回填":"送出印象，邀请 TA 回填"}　→</button></form>
    <p class="hint">${!mine?"送出后将用这个昵称创建你的"+(grad?target.year+" 届毕业册":"印象簿")+"。<br>":""}${storageHint(!!mine,grad)}</p>`+
    (mine?back:""));
  counters();
  const v=version;
  submit(async fields=>{
    const {book}=await api.request("send",{...fields,id:target.id});
    if (v!==version) return;
    history.replaceState(null,"","#book/"+book.id);
    spread(cover("送到啦！",book.year,received?"你们交换了彼此眼中的模样。":"等一等，也许很快就有回信。",grad),
      `<h2>${who} 收到你的印象了</h2><p class="lead">${received?"你们的"+shortName(book)+"里各多了一页。":"TA 可以直接回填给你，回来翻开自己的"+shortName(book)+"就能看到。"}</p>
      <button class="primary">翻开我的${shortName(book)}　→</button><p class="hint">${storageHint(true,grad)}</p>`);
    root.querySelector("button").onclick=render;
    scrollTo(0,0);
  });
}
function album({book,cards},focus,sample=false) {
  const grad=isGrad(book);
  setScene(grad);
  const pending=cards.filter(c=>!c.replied).length;
  root.innerHTML=`<div class="album">
    <header class="summary"><div><div class="year">${book.year}${grad?" 届":""}　/　${sample?"示例"+shortName(book):bookName(book)}</div>
    <h1>${esc(book.name)}的${shortName(book)}</h1><p>收到 <strong>${cards.length}</strong> 份印象　·　已互填 <strong>${cards.length-pending}</strong> 份</p></div>${art(grad)}</header>
    <div class="actions">${sample?`<a class="primary" href="#${grad?"graduation":""}">创建我的${shortName(book)} →</a>`:'<button class="primary" id="invite">'+(book.open?(grad?"邀请同学":"邀请海报 ↗"):"恢复接收")+'</button>'}
    <button class="outline" id="export" ${cards.length?"":"disabled"}>导出印象 ↓</button></div>
    ${sample?'<p class="hint">以下为虚构示例，可以试试导出。</p>':'<p class="hint">'+(book.open?"仅自己可见":"已暂停接收新印象，朋友仍可回填")+'　<button id="refresh">刷新</button>'+(book.open?'　<button id="pause">暂停接收</button>':'')+'</p>'}
    ${cards.length?`<div class="tabs"><button aria-pressed="true">全部 ${cards.length}</button><button aria-pressed="false">待回填 ${pending}</button></div>`:""}
    <div id="list"></div>
    <p class="hint">${sample?"":storageHint(true,grad)}</p>
    </div>`;
  const list=root.querySelector("#list");
  function paint(filter) {
    root.querySelectorAll(".tabs button").forEach((b,i)=>b.setAttribute("aria-pressed",String(!!i===filter)));
    list.innerHTML=cards.filter(c=>!filter||!c.replied).map(c=>`
      <article id="card${c.id}"><header><span class="avatar">${esc(sample?c.name.slice(-1):Array.from(c.name)[0])}</span>
      <div><strong>${esc(c.name)}</strong><time>${date(c.created_at)}</time></div>
      ${c.replied?'<span class="mutual">✓ 已互填</span>':sample?'<span class="mutual">待回填</span>':'<a href="#write/'+c.sender+'">回填给 TA ↗</a>'}
      <button class="export-one" data-card="${c.id}" aria-label="导出${esc(c.name)}写的印象">导出 ↓</button></header>
      ${pair(c)}</article>`).join("")||'<p class="empty">'+(filter?"都回填好啦！":grad?"还没有收到留言。<br>把邀请发给你的同桌吧。":"还没有收到印象。<br>把邀请发给最早认识你的那个人吧。")+'</p>';
  }
  list.onclick=event=>{
    const action=event.target.closest(".export-one");
    if (action) showExports(book,cards,action.dataset.card);
  };
  paint(false);
  root.querySelectorAll(".tabs button").forEach((b,i)=>b.onclick=()=>paint(!!i));
  root.querySelector("#export").onclick=async event=>{
    if (sample) return showExports(book,cards);
    const button=event.currentTarget;
    button.disabled=true;
    button.textContent="正在汇总…";
    try {
      const fresh=await api.readAll(book.id);
      if (!button.isConnected) return;
      if (fresh.cards.length!==cards.length) album(fresh);
      showExports(fresh.book,fresh.cards);
    } catch (e) { note(e.message); }
    finally {button.disabled=false;button.textContent="导出印象 ↓";}
  };
  if (sample) return;
  root.querySelector("#refresh").onclick=render;
  async function toggle() {
    try { await api.request("toggle",{id:book.id,open:!book.open});render(); }
    catch (e) { note(e.message); }
  }
  root.querySelector("#invite").onclick=()=>book.open?invite(book):toggle();
  if (book.open) root.querySelector("#pause").onclick=()=>{
    if (confirm("暂停后，邀请链接不再接收新留言。你写过的朋友仍能回填。")) toggle();
  };
  try { cards.forEach(c=>api.mark(c.id)); } catch { note("此浏览器无法保存已读状态。"); }
  if (focus==="invite") {
    history.replaceState(null,"","#book/"+book.id);
    invite(book);
  } else if (/^\d+$/.test(focus)) document.getElementById("card"+focus)?.scrollIntoView({block:"center"});
}
async function render() {
  const v=++version;
  modal.close();
  root.textContent="正在翻开印象簿…";
  scrollTo(0,0);
  const [mode,id,focus]=location.hash.slice(1).split("/");
  try {
    if (mode==="postcard") return postcard();
    if (mode==="sample") {
      const grad=id==="graduation";
      return album({book:{year:grad?cohort:year,name:"我",kind:grad?"graduation":"annual"},cards:grad?classmates:demo},null,true);
    }
    if (mode==="write") {
      const visit=await api.request("visit",{id});
      if (v===version) writeCard(visit);
    } else if (mode==="book") {
      const data=await api.readAll(id);
      if (v===version) album(data,focus);
    } else {
      const books=await api.books();
      if (v!==version) return;
      const grad=mode==="graduation";
      const owned=books.filter(b=>isGrad(b)===grad);
      const current=!grad && owned.find(b=>b.year===year);
      if (current) location.replace("#book/"+current.id);
      else landing(owned,grad);
    }
  } catch(e) {
    if (v!==version) return;
    root.innerHTML='<section class="error"><h2>没能翻开这一页</h2><p>'+esc(e.message)+'</p><button class="outline">重试</button>　<a href="../#mine">我的邀请 ↗</a></section>';
    root.querySelector("button").onclick=render;
  }
}
onhashchange=render;
addEventListener("storage",e=>{if (!e.key || e.key==="branches.christmas.account" || e.key==="branches.impressions.device") render();});
addEventListener("pageshow",e=>{if (e.persisted) render();});
render();
