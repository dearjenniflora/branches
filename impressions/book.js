const api = impressionClient;
const root = document.querySelector("main"), modal = document.querySelector("dialog");
const year = new Date(Date.now()+8*3600000).getUTCFullYear();
const esc = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const date = s => new Date(s.replace(" ","T")+"Z").toLocaleDateString("zh-CN",{month:"long",day:"numeric"});
const cats = '<img class="cats" src="friends.jpg" alt="两只围着围巾的小猫一起写印象簿">';
const nickname = '<label class="nickname">你的昵称<input required maxlength="16" name="name" autocomplete="nickname" placeholder="朋友们怎么称呼你？"></label>';
const demo = [
  ["小A","总戴着耳机坐在最后一排，感觉很难搭话。","现在我一戴耳机，你就凑过来问：“分我一只？”"],
  ["小B","以为你是那种出门会把行程精确到分钟的人。","原来会跟我一起坐反方向的车，然后笑着说：“去看看终点站吧！”"],
  ["小C","开学那天你帮我搬箱子，我想，这个人好热心。","三年了，每次我说搬家，你还是第一个问我：“周几？”"]
].map(([name,first,now],i)=>({name,first,now,created_at:year+"-12-"+(15-i)+" 04:00:00",replied:i!==1,id:i}));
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
function storageHint(created=false) {
  const u=api.account();
  if (u) return "已登录枝间账号 "+esc(u.username)+"，可跨设备查看。";
  if (created) return "这是访客印象簿，请用此浏览器在未登录时查看。<br>清除浏览器数据会失去访问权。";
  return '访客印象簿仅凭本浏览器找回，清除数据会失去访问权。<br>想换设备查看？请先<a href="../#account" target="_blank" rel="noopener">登录枝间 ↗</a>';
}
function cover(title="年末印象簿",y=year,sub="从初见到现在，我在你眼里变了吗？") {
  return `<header class="cover"><div class="year">✦　${y}　✦</div>
    <h1>${title}</h1>${cats}<p>${sub}</p></header>`;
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
    if (Object.values(fields).some(x=>!x.trim())) return note("还有空白的地方，填好再送出吧。");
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
    <section><b>现印象</b><p>${esc(card.now)}</p></section></div>`;
}
function landing(books) {
  spread(cover(),`<h2>收集朋友眼中的我</h2>
    <p class="lead">发给朋友互填，年末一键导出整本印象簿。</p>
    <a class="sample" href="#sample"><span>来自 ${demo[0].name} 的印象</span><small>翻看示例 ↗</small>${pair(demo[0])}</a>
    <form>${nickname}<button class="primary">生成我的邀请　→</button></form>
    <p class="hint">${storageHint()}</p>`);
  if (books.length) root.insertAdjacentHTML("beforeend",'<p class="footer">'+books.map(b=>'<a href="#book/'+b.id+'">'+b.year+' 年印象簿 ↗</a>').join("　")+'</p>');
  const v=version;
  submit(async fields=>{
    const {book}=await api.request("create",{...fields,year});
    if (version===v) location.hash="book/"+book.id+"/invite";
  });
}
function invite(book) {
  const url=new URL("#write/"+book.id,location.href).href;
  const local=["localhost","127.0.0.1"].includes(location.hostname);
  pop("邀请朋友写印象",`<p>刚认识我的时候，你觉得我是个什么样的人？现在呢？写给我，我也可以回填给你。</p>
    <input readonly aria-label="邀请链接" value="${esc(url)}"><p class="hint">${local?"本机预览链接，请用本机另一浏览器或无痕窗口试填。":"链接只展示你的昵称。收到的印象仅你可读。"}</p>
    <button class="primary copy">复制邀请链接</button><button class="text share" hidden>分享给朋友 ↗</button>`);
  const input=modal.querySelector("input");
  input.onclick=()=>input.select();
  modal.querySelector(".copy").onclick=async()=>{
    try { await navigator.clipboard.writeText(url); modal.querySelector(".copy").textContent="邀请链接已复制 ✓"; }
    catch { input.focus();input.select();modal.querySelector(".copy").textContent="已选中，请长按复制链接"; }
  };
  if (!local && navigator.share) {
    const share=modal.querySelector(".share");
    share.hidden=false;
    share.onclick=()=>navigator.share({title:book.name+"的年末印象簿",text:"从初见到现在，我在你眼里变了吗？来互填吧！",url}).catch(()=>{});
  }
}
function field(key,title,tip) {
  return `<label><b>${title}</b><small>0 / 180</small><textarea required maxlength="180" name="${key}" placeholder="${tip}" rows="5"></textarea></label>`;
}
function writeCard({mine,target,sent,received,allowed}) {
  const who=esc(target.name);
  if (mine?.id===target.id) return location.replace("#book/"+mine.id);
  const back=mine?'<a class="text" href="#book/'+mine.id+'">回我的印象簿 →</a>':'<a class="text" href="#">我也要收集印象 →</a>';
  if (sent || !allowed) {
    spread(cover(),'<h2>'+(sent?"已经写给 "+who+" 啦":who+" 暂停接收新印象了")+'</h2>'+back);
    return;
  }
  spread(cover("年末印象簿",target.year,received?"这一次，换你写给我。":"刚认识我的那天，你还记得吗？"),
    `<h2>${received?"回填给":"写给"} ${who}</h2>
    <p class="lead">写下的印象只有 ${who} 能看和导出。</p>
    <form><div class="pair writing">${field("first","初印象","初见时，觉得 TA…")}
    ${field("now","现印象","熟悉以后，发现 TA…")}</div>
    ${mine?'<p>署名　<strong>'+esc(mine.name)+'</strong></p>':nickname}
    <button class="primary">${received?"送出回填":"送出印象，邀请 TA 回填"}　→</button></form>
    <p class="hint">${!mine?"送出后将用这个昵称创建你的印象簿。<br>":""}${storageHint(!!mine)}</p>`+
    (mine?back:""));
  for (const input of root.querySelectorAll("textarea")) input.oninput=()=>input.previousElementSibling.textContent=input.value.length+" / 180";
  const v=version;
  submit(async fields=>{
    const {book}=await api.request("send",{...fields,id:target.id});
    if (v!==version) return;
    history.replaceState(null,"","#book/"+book.id);
    spread(cover("送到啦！",book.year,received?"你们交换了彼此眼中的模样。":"等一等，也许很快就有回信。"),
      `<h2>${who} 收到你的印象了</h2><p class="lead">${received?"你们的印象簿里各多了一页。":"TA 可以直接回填给你，回来翻开自己的印象簿就能看到。"}</p>
      <button class="primary">翻开我的印象簿　→</button><p class="hint">${storageHint(true)}</p>`);
    root.querySelector("button").onclick=render;
    scrollTo(0,0);
  });
}
function album({book,cards},focus,sample=false) {
  const pending=cards.filter(c=>!c.replied).length;
  root.innerHTML=`<div class="album">
    <header class="summary"><div><div class="year">${book.year}　/　${sample?"示例印象簿":"年末印象簿"}</div>
    <h1>${esc(book.name)}的印象簿</h1><p>收到 <strong>${cards.length}</strong> 份印象　·　已互填 <strong>${cards.length-pending}</strong> 份</p></div>${cats}</header>
    <div class="actions">${sample?'<a class="primary" href="#">创建我的印象簿 →</a>':'<button class="primary" id="invite">'+(book.open?"邀请朋友":"恢复接收")+'</button>'}
    <button class="outline" id="export" ${cards.length?"":"disabled"}>导出印象 ↓</button></div>
    ${sample?'<p class="hint">以下为虚构示例，可以试试导出。</p>':'<p class="hint">'+(book.open?"仅自己可见":"已暂停接收新印象，朋友仍可回填")+'　<button id="refresh">刷新</button>'+(book.open?'　<button id="pause">暂停接收</button>':'')+'</p>'}
    ${cards.length?`<div class="tabs"><button aria-pressed="true">全部 ${cards.length}</button><button aria-pressed="false">待回填 ${pending}</button></div>`:""}
    <div id="list"></div>
    <p class="hint">${sample?"":storageHint(true)}</p>
    </div>`;
  const list=root.querySelector("#list");
  function paint(filter) {
    root.querySelectorAll(".tabs button").forEach((b,i)=>b.setAttribute("aria-pressed",String(!!i===filter)));
    list.innerHTML=cards.filter(c=>!filter||!c.replied).map(c=>`
      <article id="card${c.id}"><header><span class="avatar">${esc(sample?c.name.slice(-1):Array.from(c.name)[0])}</span>
      <div><strong>${esc(c.name)}</strong><time>${date(c.created_at)}</time></div>
      ${c.replied?'<span class="mutual">✓ 已互填</span>':sample?'<span class="mutual">待回填</span>':'<a href="#write/'+c.sender+'">回填给 TA ↗</a>'}
      <button class="export-one" data-card="${c.id}" aria-label="导出${esc(c.name)}写的印象">导出 ↓</button></header>
      ${pair(c)}</article>`).join("")||'<p class="empty">'+(filter?"都回填好了，明年再见！":"还没有收到印象。<br>把邀请发给最早认识你的那个人吧。")+'</p>';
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
    if (mode==="sample") return album({book:{year,name:"我"},cards:demo},null,true);
    if (mode==="write") {
      const visit=await api.request("visit",{id});
      if (v===version) writeCard(visit);
    } else if (mode==="book") {
      const data=await api.readAll(id);
      if (v===version) album(data,focus);
    } else {
      const books=await api.books();
      if (v!==version) return;
      const current=books.find(b=>b.year===year);
      if (current) location.replace("#book/"+current.id);
      else landing(books);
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
