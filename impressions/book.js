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
  document.querySelector('meta[name=theme-color]').content=grad?"#e1efe2":"#e4edf8";
  const picker=document.querySelector(".editions");
  picker.hidden=!switchable;
  picker.querySelectorAll("a").forEach((a,i)=>a.setAttribute("aria-current",!!i===grad?"page":"false"));
}
const cats = '<img class="cats" src="friends.jpg" alt="两只围着围巾的小猫一起写印象簿">';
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
function storageHint(legacy=false) {
  if(legacy)return '本机访客旧簿，仅限原浏览器查看。　<a href="#previous">其他旧簿</a>　<a href="#">回到账号</a>';
  return '已登录枝间账号，可跨设备查看。　<a href="../#account">管理账号</a>'+
    (api.hasPrevious()?'　<a href="#previous">本机访客旧簿</a>':'');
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
    catch (e) { if(e.status===401) return render(); note(e.message); }
    finally { form.inert=false; button.textContent=label; }
  };
}
function pair(card) {
  return `<div class="pair"><section><b>初印象</b><p>${esc(card.first)}</p></section>
    <section><b>现印象</b><p>${esc(card.now)}</p></section></div>`+
    (card.wish?`<div class="wish"><b>毕业赠言</b><p>${esc(card.wish)}</p></div>`:"");
}
function landing(books,grad) {
  setScene(grad);
  const sample=grad?classmates[0]:demo[0];
  const years=Array.from({length:year+9-1900},(_,i)=>year+8-i);
  const graduationForm=`<div class="class-form">${nickname.replace("朋友们怎么称呼你？","同学怎么叫你？")}
    <label>毕业年份<select name="year">${years.map(y=>`<option value="${y}" ${y===cohort?"selected":""}>${y} 届</option>`).join("")}</select></label></div>`;
  const previous=books.map(b=>`<a href="#book/${b.id}">${b.year}${grad?" 届毕业册":" 年印象簿"} ↗</a>`).join("　");
  spread(grad?cover("毕业纪念册",cohort,"从开学那天，到毕业这天。",true):cover(),
    `<h2>${grad?"给同学留一页":"收集朋友眼中的我"}</h2>
    <p class="lead">${grad?"互填初印象和现印象，留一句毕业赠言。":"发给朋友互填，年末一键导出整本印象簿。"}</p>
    ${previous?'<div class="owned">翻开我的　'+previous+'</div>':""}
    <a class="sample" href="${grad?"#sample/graduation":"#sample"}"><span>来自 ${sample.name} 的印象</span><small>翻看示例 ↗</small>${pair(sample)}</a>
    <form>${grad?graduationForm:nickname}<button class="primary">${grad?"生成毕业册邀请海报":"生成邀请海报"}　→</button></form>
    <p class="hint">${storageHint()}</p>`);
  if (grad) {
    const select=root.querySelector("select");
    select.onchange=()=>{
      root.querySelector(".year").textContent="✦　"+select.value+" 届　✦";
      const known=books.find(b=>b.year===Number(select.value));
      const input=root.querySelector("input");
      input.disabled=!!known;
      input.value=known?.name || input.dataset.draft || "";
      root.querySelector("form button").textContent=known?"翻开我的毕业册　→":"生成毕业册邀请海报　→";
    };
    root.querySelector("input").oninput=e=>e.target.dataset.draft=e.target.value;
    select.onchange();
  }
  const v=version;
  submit(async fields=>{
    const y=grad?Number(fields.year):year;
    const known=books.find(b=>b.year===y);
    if (known) {location.hash="book/"+known.id;return;}
    const {book}=await api.request("create",{...fields,year:y,kind:grad?"graduation":"annual"});
    if (version===v) location.hash="book/"+book.id+"/invite";
  });
}
function invite(book) {
  const url=new URL("#write/"+book.id,location.href).href;
  const title=isGrad(book)?"毕业册邀请海报":"印象簿邀请海报";
  pop(title,`<div class="poster-panel">
    <img alt="${esc(book.name)}邀请你互写初印象和现印象" width="1080" height="1440" hidden>
    <div class="poster-status" role="status">正在生成海报…</div>
    <button type="button" class="outline retry" hidden>重新生成海报</button>
    <div class="poster-link">
      <a class="save" download="${book.year}-${title}.png" hidden>保存海报</a>
      <button type="button" class="copy" aria-live="polite">复制邀请链接</button>
    </div>
    <input hidden readonly aria-label="邀请链接" value="${esc(url)}">
  </div>`);
  const panel=modal.querySelector(".poster-panel");
  const img=panel.querySelector("img"),save=panel.querySelector(".save");
  const status=panel.querySelector(".poster-status"),retry=panel.querySelector(".retry");
  const copy=panel.querySelector(".copy"),input=panel.querySelector("input");
  input.onclick=()=>input.select();
  copy.onclick=async()=>{
    try {
      await navigator.clipboard.writeText(url);
      copy.textContent="已复制 ✓";
    } catch {
      input.hidden=false;
      input.focus();input.select();input.setSelectionRange(0,url.length);
      copy.textContent="已选中，请复制";
    }
  };
  async function renderPoster(){
    retry.hidden=true;
    status.textContent="正在生成海报…";
    try {
      const canvas=await ticket.paint(document.createElement("canvas"),book.year,book.name,url,isGrad(book));
      if(!panel.isConnected||!modal.open)return;
      save.href=img.src=canvas.toDataURL("image/png");
      await img.decode();
      img.hidden=save.hidden=false;
      status.textContent="微信内长按保存海报";
    } catch {
      status.textContent="海报暂时无法生成，请重试或复制下方链接。";
      retry.hidden=false;
    }
  }
  retry.onclick=renderPoster;
  renderPoster();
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
function writeCard({mine,target,sent,received,allowed},legacy=false) {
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
    <p class="lead">写下的印象只有 ${who} 能看和导出。</p>
    <form><div class="pair writing">${field("first","初印象",grad?"刚开学那会儿…":"初见时，觉得 TA…")}
    ${field("now","现印象",grad?"快毕业了，才发现…":"熟悉以后，发现 TA…")}</div>
    ${grad?'<label>毕业赠言（选填）<small>0 / 180</small><textarea name="wish" maxlength="180" rows="2" placeholder="毕业以后，我们约好…"></textarea></label>':""}
    ${mine?'<p>署名　<strong>'+esc(mine.name)+'</strong></p>':nickname}
    <button class="primary">${received?"送出回填":"送出印象，邀请 TA 回填"}　→</button></form>
    <p class="hint">${!mine?"送出后将用这个昵称创建你的"+(grad?target.year+" 届毕业册":"印象簿")+"。<br>":""}${storageHint(legacy)}</p>`+
    (mine?back:""));
  counters();
  const v=version;
  submit(async fields=>{
    const {book}=await api.request("send",{...fields,id:target.id},legacy);
    if (v!==version) return;
    history.replaceState(null,"","#book/"+book.id);
    spread(cover("送到啦！",book.year,received?"你们交换了彼此眼中的模样。":"等一等，也许很快就有回信。",grad),
      `<h2>${who} 收到你的印象了</h2><p class="lead">${received?"你们的"+shortName(book)+"里各多了一页。":"TA 可以直接回填给你，回来翻开自己的"+shortName(book)+"就能看到。"}</p>
      <button class="primary">翻开我的${shortName(book)}　→</button><p class="hint">${storageHint(legacy)}</p>`);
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
    <div class="actions">${sample?`<a class="primary" href="#${grad?"graduation":""}">创建我的${shortName(book)} →</a>`:'<button class="primary" id="invite">'+(book.open?"邀请海报":"恢复接收")+'</button>'}
    <button class="outline" id="export" ${cards.length?"":"disabled"}>导出印象 ↓</button></div>
    ${sample?'<p class="hint">以下为虚构示例，可以试试导出。</p>':'<p class="hint">'+(book.open?"仅自己可见":"已暂停接收新印象，朋友仍可回填")+'　<button id="refresh">刷新</button>'+(book.open?'　<button id="pause">暂停接收</button>':'')+'</p>'}
    ${cards.length?`<div class="tabs"><button aria-pressed="true">全部 ${cards.length}</button><button aria-pressed="false">待回填 ${pending}</button></div>`:""}
    <div id="list"></div>
    <p class="hint">${sample?"":storageHint(book.legacy)}</p>
    </div>`;
  const list=root.querySelector("#list");
  function paint(filter) {
    root.querySelectorAll(".tabs button").forEach((b,i)=>b.setAttribute("aria-pressed",String(!!i===filter)));
    list.innerHTML=cards.filter(c=>!filter||!c.replied).map(c=>`
      <article id="card${c.id}"><header><span class="avatar">${esc(sample?c.name.slice(-1):Array.from(c.name)[0])}</span>
      <div><strong>${esc(c.name)}</strong><time>${date(c.created_at)}</time></div>
      ${c.replied?'<span class="mutual">✓ 已互填</span>':sample?'<span class="mutual">待回填</span>':'<a href="#write/'+c.sender+(book.legacy?"/previous":"")+'">回填给 TA ↗</a>'}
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
    try { await api.request("toggle",{id:book.id,open:!book.open},book.legacy);render(); }
    catch (e) { if(e.status===401) return render(); note(e.message); }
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
async function loginFirst(mode) {
  const grad=mode==="graduation";
  const writing=mode==="write"||mode==="postcard";
  const intent=writing?"互写印象":grad?"打开毕业册":"打开印象簿";
  setScene(grad,!writing);
  spread(grad?cover("毕业纪念册",cohort,"从开学那天，到毕业这天。",true):cover(),
    `<div class="account-entry"><h2>登录后${intent}</h2>
      <div id="auth">正在打开登录页…</div>
      <button type="button" class="text example">翻看示例 ↗</button></div>`);
  const host=root.querySelector("#auth"),sample=root.querySelector(".example"),v=version;
  sample.onclick=()=>location.hash=grad?"sample/graduation":"sample";
  const {signInFirst}=await import("../assets/invite-login.js?v=1");
  if(v!==version)return;
  const description=mode==="postcard"?"登录后写张印象卡，保存成图片发给朋友。":writing?
    "登录后继续这份邀请，朋友只会看到你的署名和留言。":
    "使用枝间账号登录，换设备也能查看收到的印象。";
  await signInFirst(host,sample,intent,description,()=>{if(v===version)render()});
}
async function render() {
  const v=++version;
  modal.close();
  root.textContent="正在翻开印象簿…";
  scrollTo(0,0);
  const [mode,id,focus]=location.hash.slice(1).split("/");
  try {
    if (!api.account() && mode!=="sample") return await loginFirst(mode);
    if (mode==="postcard") return postcard();
    if (mode==="sample") {
      const grad=id==="graduation";
      return album({book:{year:grad?cohort:year,name:"我",kind:grad?"graduation":"annual"},cards:grad?classmates:demo},null,true);
    }
    if (mode==="previous") {
      const old=await api.books(true);
      if(v!==version)return;
      setScene(false,false);
      const links=old.map(b=>`<a class="text" href="#book/${b.id}">${b.year} · ${esc(b.name)}的${shortName(b)} ↗</a>`).join("");
      root.innerHTML=`<div class="album"><h2>本机访客旧簿</h2>
        <p class="lead">${old.length?"旧簿保留在原浏览器里，可以查看、回填和导出。":"这个浏览器里没有旧簿。"}</p>
        ${links}<a class="text" href="#">回到账号 →</a></div>`;
      return;
    }
    if (mode==="write") {
      const legacy=focus==="previous";
      const visit=await api.request("visit",{id},legacy);
      if(legacy&&!visit.received)throw new Error("请从本机旧簿中的留言回填。");
      if (v===version) writeCard(visit,legacy);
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
    if(e.status===401&&!api.account())return loginFirst(mode);
    root.innerHTML='<section class="error"><h2>没能翻开这一页</h2><p>'+esc(e.message)+'</p><button class="outline">重试</button>　<a href="../#mine">我的邀请 ↗</a></section>';
    root.querySelector("button").onclick=render;
  }
}
onhashchange=render;
addEventListener("storage",e=>{if (!e.key || e.key==="branches.christmas.account" || e.key==="branches.impressions.device") render();});
addEventListener("pageshow",e=>{if (e.persisted) render();});
render();
