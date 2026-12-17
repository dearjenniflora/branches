import {specimen} from "./herbarium.js";
import qr from "../christmas/vendor/qrcodegen.js";
import {recordBox} from "./record.js";
const $=s=>document.querySelector(s), main=$("main"), modal=$("dialog");
const api=reserveClient, call=api.call;
const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const categories=["大学四年","考研与读研","留学生活","第一次工作","三百六十行","人生第一次","走过的弯路","其他人生体验"];
const scopes={public:"公开",link:"仅链接可见",locked:"口令访问"};
const paths={
 pen:"M4 16L17 3Q19 1 21 4L21 6L8 19L3 21Z M14 6L18 10M4 16L8 19M13 21H22",
 ear:"M3 15V12A9 9 0 0 1 21 12V15M3 13Q3 12 6 12H7V21H6Q3 21 3 18Z M21 13Q21 12 18 12H17V21H18Q21 21 21 18Z",
 mail:"M2 5H22V19H2ZM2 6L12 14L22 6", back:"M20 12H4M11 5L4 12L11 19",
 plus:"M12 4V20M4 12H20", tape:"M2 5H22V19H2ZM6 19L8 16H16L18 19M7 8H17A2.5 2.5 0 0 1 17 13H7A2.5 2.5 0 0 1 7 8ZM8 10.5H8.2M16 10.5H16.2",
 shuffle:"M3 5H6C11 5 13 19 18 19H22M19 16L22 19L19 22M3 19H6Q8 19 10 15M14 8Q16 5 18 5H22M19 2L22 5L19 8"
};
const icon=name=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const sprig=(cls="botany")=>`<svg class="${cls}" aria-hidden="true" viewBox="0 0 100 64" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"><path d="M15 55Q44 50 76 13M35 48L22 23M51 38L49 11M42 46L72 48M62 29L86 28"/><g fill="currentColor"><path d="M33 44Q14 39 18 16Q35 20 33 44M50 34Q37 17 51 3Q61 15 50 34M64 25Q66 8 86 7Q84 22 64 25M63 29Q77 17 94 29Q83 39 63 29M44 45Q65 38 77 54Q56 60 44 45"/></g><g stroke="#ffffe6" stroke-width=".7"><path d="M33 44L21 23M50 34L51 11M64 25L80 12M63 29L85 29M44 45L68 51"/></g><path d="M23 53L10 42M53 39L81 41"/><g fill="#aa5635" stroke="none"><circle cx="9" cy="41" r="3.5"/><circle cx="80" cy="41" r="3"/><circle cx="87" cy="43" r="2.8"/></g></svg>`;
const date=t=>new Date(t).toLocaleDateString("zh-CN",{year:"numeric",month:"long",day:"numeric"});
const identity=()=>api.account()?"已登录枝间，换设备也能找回。":'访客身份仅限本浏览器，清除数据会失去管理权。想跨设备查看，请先<a href="../#account">登录枝间</a>。';
let revision=0, cleanup=()=>{}, category=-1,q="",lastForest="forest",offset=0;
let ticketKey=id=>"reserve.ticket."+id;
const key=id=>sessionStorage.getItem(ticketKey(id))||"";
function toast(msg){
  const el=$("#toast");el.textContent=msg;clearTimeout(toast.t);
  toast.t=setTimeout(()=>el.textContent="",3500);
}
function bind(el,handler,event="click"){
  if(!el) return;
  el.addEventListener(event,async e=>{
    e.preventDefault();
    const btn=e.submitter||el;
    if(btn.disabled) return;
    btn.disabled=true;
    try{await handler(e)}catch(err){toast(err.message)}
    finally{btn.disabled=false}
  });
}
const submit=fn=>bind($("form"),()=>fn(Object.fromEntries(new FormData($("form")))),"submit");
function sheet(title,caption,html,wide=false){
  main.innerHTML=`<section class="sheet ${wide?"wide":""}"><header><div class="folio">${caption}</div><h2>${esc(title)}</h2></header>${html}</section>`;
}
const groupLink=gid=>gid==="forest"?"#browse":"#g/"+gid;
const back=(gid="forest")=>`<div class="center end"><a class="text" href="${groupLink(gid)}">${icon("back")}${gid==="forest"?"回到公共森林":"回到主题保留地"}</a></div>`;
const createLink='<a class="text create" href="#new">'+icon("plus")+'创建自己的保留地</a>';
function home(){
  main.innerHTML=`<section class="landing"><a class="mail" href="#mine" aria-label="打开森林邮筒"></a>
    ${sprig()}<h1>人类经验保留地</h1><div class="english">HUMAN EXPERIENCE RESERVE</div>
    <p class="verse">或许你习以为常的事情，<br>正是另一个人无从得知的答案。</p>
    <div class="choices"><a class="btn primary" href="#write">${icon("pen")}留下一段经验</a><a class="btn" href="#browse">${icon("ear")}听听别人的人生</a></div>
    <a class="text create" href="#campus"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2 9L12 3L22 9L12 15Z M6 12V17Q12 22 18 17V12M22 9V17"/></svg>校园经验库　→</a></section>`;
}
function share(hash,title){
  const url=new URL(hash,location.href).href;
  const school=hash.startsWith("#school/")||!!document.querySelector(".campThread");
  modal.innerHTML=`<h2 id="dialogTitle">${esc(title)}</h2><p class="sub">${school?"扫码或复制链接，分享给同学":"扫码或复制链接，把这片森林分享给朋友"}</p><canvas aria-label="分享二维码"></canvas><input aria-label="分享链接" readonly value="${esc(url)}"><div class="row end"><button class="btn primary" id="copy">复制链接</button><button class="btn" id="save">保存二维码</button><button class="text" id="close">关闭</button></div>`;
  const code=qr.QrCode.encodeText(url,qr.QrCode.Ecc.MEDIUM),c=$("canvas"),ctx=c.getContext("2d");
  c.width=c.height=(code.size+8)*10;ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle="#193d2c";
  for(let x=0;x<code.size;x++)for(let y=0;y<code.size;y++)if(code.getModule(x,y))ctx.fillRect((x+4)*10,(y+4)*10,10,10);
  modal.showModal();
  $("#copy").onclick=async e=>{
    try{await navigator.clipboard.writeText(url);e.target.textContent="已复制"}
    catch{$("dialog input").select();e.target.textContent="请长按复制"}
  };
  $("#save").onclick=()=>{const a=document.createElement("a");a.href=c.toDataURL();a.download="人类经验保留地.png";a.click()};
  $("#close").onclick=()=>modal.close();
}
function create(){
  sheet("创建自己的保留地","PLANT A GROVE",`<form>
    <label>保留地的名字<input name="title" required maxlength="40" placeholder="写给下一届高三的你"></label>
    <label>想收集什么？<textarea name="intro" maxlength="180" placeholder="毕业前，给还没见过面的学弟学妹留段话吧。"></textarea></label>
    <label>谁可以来听和投稿？<select name="scope"><option value="link">仅链接可见</option><option value="locked">口令访问</option><option value="public">公开</option></select></label>
    <label hidden id="pass">访问口令<input name="pass" disabled type="password" minlength="6" maxlength="64" placeholder="至少 6 位，请单独发给朋友" autocomplete="new-password"></label>
    <p class="sub" id="hint"></p><p class="sub end">${identity()}</p>
    <div class="row"><button class="btn primary">种下这片森林</button></div></form>`);
  const scope=$("select");
  scope.onchange=()=>{
    const locked=scope.value==="locked";
    $("#pass").hidden=$("#pass input").disabled=!locked;
    $("#pass input").required=locked;
    $("#hint").textContent={public:"所有人可以发现这里，投稿也会进入公共森林。",link:"拿到主题或单条经验链接的人都可以进入，链接可转发。",locked:"请另行保管口令。分享链接和二维码不包含口令。"}[scope.value]+" 创建后可见范围固定。";
  };scope.onchange();
  submit(async data=>{const g=await call("create",data);location.hash="g/"+g.id;toast("保留地已创建，可以邀请朋友了。")});
}
const tabs=groups=>`<div class="tabs"><a href="#browse" class="${groups?"":"active"}">公共森林</a><a href="#groups" class="${groups?"active":""}">主题保留地</a><a href="#new">＋ 创建</a></div>`;
function card(l){
  return `<a class="card" href="#l/${l.id}/${l.grove}"><div class="cap">${categories[l.category]} · ${l.mime?icon("tape")+" "+duration(l.seconds):"手记"}${sprig("sprig")}</div><h3>致${esc(l.recipient)}</h3><p>${esc(l.excerpt||"点开这盘磁带，听一听我的故事。")}</p><small>${esc(l.signature)} · ${date(l.created)}</small></a>`;
}
const duration=n=>Math.floor(n/60)+":"+String(n%60).padStart(2,"0");
async function groups(rev,start=0){
  const {groves}=await call("groups",{offset:start});
  if(rev!==revision)return;
  sheet("主题保留地","GROVES",tabs(true)+`<div class="grid">${groves.map(g=>`<a class="card" href="#g/${g.id}"><div class="cap">${g.total} 片叶子${sprig("sprig")}</div><h3>${esc(g.title)}</h3><p>${esc(g.intro)}</p><small>${g.collecting?"正在征集":"已暂停征集"} →</small></a>`).join("")}</div>
    <div class="center">${!groves.length?"<p>这里还没有公开的主题。</p>":""}${createLink}</div>`+pages(start,groves.length===24),true);
  pageButtons(start,n=>groups(rev,n),24);
}
const pages=(start,more)=>`<div class="row end">${start?'<button class="text" id="prev">上一页</button>':""}${more?'<button class="text" id="next">下一页</button>':""}</div>`;
function pageButtons(start,fn,step=12){
  for(const [id,delta] of [["#prev",-step],["#next",step]])bind($(id),async()=>{await fn(start+delta);scrollTo(0,0)});
}
function gate(gid){
  sheet("这里有一封加锁的邀请","PRIVATE GROVE",`<form><label>访问口令<input type="password" name="pass" required maxlength="64" autocomplete="off"></label><div class="row"><button class="btn primary">进入保留地</button></div></form>`);
  submit(async ({pass})=>{
    const r=await call("browse",{grove:gid,pass});
    if(r.ticket) sessionStorage.setItem(ticketKey(gid),r.ticket);
    if(r.locked) throw Error("请输入口令。");
    if(location.hash.startsWith("#l/")) location.hash="l/"+location.hash.split("/")[1]+"/"+gid;
    route();
  });
}
function report(op,fields){
  bind($("#report"),async()=>{
    if(!confirm("向枝间提交这条内容的举报？"))return;
    await call(op,fields);toast("已收到举报，谢谢你。");
  });
}
async function browse(gid,rev,start=0,write=false){
  const data={grove:gid,ticket:key(gid),category,q,offset:start};
  const result=await call("browse",data);
  if(rev!==revision)return;
  if(result.locked)return gate(result.gate);
  const {grove:g,leaves,more}=result, pub=gid==="forest";
  if(write) return compose(g);
  offset=start;
  const post=g.collecting?`<a class="btn primary" href="#write/${gid}">${icon("pen")}留下一段经验</a>`:"<small>已暂停征集</small>";
  const head=pub?tabs(false):`<div class="center"><p>${esc(g.intro)}</p><small>${scopes[g.scope]} · ${g.collecting?"正在征集":"暂停征集"}</small>
    <div class="row end">${post}<button class="btn" id="invite">邀请朋友</button>${g.owner?`<button class="text" id="toggle">${g.collecting?"暂停":"继续"}征集</button>`:'<button id="report" class="text">举报主题</button>'}</div></div>`;
  sheet(pub?"听听别人的人生":g.title,pub?"THE FOREST":"A SHARED GROVE",head+`
    <div class="canopy">${categories.map((name,i)=>`<button class="tag ${category===i?"on":""}" aria-pressed="${category===i}" data-category="${i}">${specimen(i)}${name}</button>`).join("")}</div>
    <div class="center"><button class="text all" data-category="-1">${category===-1 ? "全部主题" : categories[category]+" · 清除筛选 ×"}</button></div>
    <form class="find"><input type="search" name="q" aria-label="搜索经验" value="${esc(q)}" maxlength="48" placeholder="搜索主题、收信人或故事"><button class="btn">寻找</button>
    <button id="random" type="button" class="btn random primary">${icon("shuffle")}随机听一段人生</button></form>
    ${leaves.length?`<div class="grid">${leaves.map(card).join("")}</div>`:`<div class="empty">${sprig()}<p>${category>=0||q?"没找到相符的叶子，换个关键词或主题试试。":"还没有人留下经验。你愿意写下第一封信吗？"}</p>${pub?'<a href="#sample" class="text">试读一封示例手记 →</a>':""}</div>`}
    ${pages(start,more)}${pub?`<div class="row end">${post}</div>`:back()}`,true);
  const refresh=n=>browse(gid,++revision,n);
  pageButtons(start,refresh);
  for(const el of document.querySelectorAll("[data-category]"))bind(el,()=>{category=category===Number(el.dataset.category)?-1:Number(el.dataset.category);q=$("[name=q]").value.trim();return refresh(0)});
  submit(({q:value})=>{q=value.trim();return refresh(0)});
  bind($("#invite"),()=>share("#g/"+gid,g.title));
  bind($("#toggle"),async()=>{await call("toggle",{grove:gid});await refresh(0)});
  report("flagGrove",data);
  bind($("#random"),async()=>{
    const r=await call("random",{...data,q:$("[name=q]").value.trim()});
    if(r.leaves?.length)location.hash="l/"+r.leaves[0].id+"/"+r.leaves[0].grove;
    else if(pub&&!q&&category===-1)location.hash="sample";
    else toast("还没有相符的投稿。");
  });
}
function compose(g){
  if(!g.collecting)return sheet("这里已暂停征集","CLOSED",back(g.id));
  sheet("留下一段经验","A LETTER TO THE NEXT",`<form><div class="center sub">寄往「${esc(g.title)}」 · ${scopes[g.scope]}</div>
  <label>致<input name="recipient" required maxlength="48" placeholder="即将第一次进实验室的你"></label>
  <label>主题<select name="category">${categories.map((c,i)=>`<option value="${i}" ${category===i?"selected":""}>${c}</option>`).join("")}</select></label>
  <label>手记 · 文字和录音至少选一项<textarea name="story" maxlength="2400" rows="5" placeholder="当年有一件事，我希望有人早点告诉我……"></textarea></label>
  <div class="record"></div>
  <label>署名<input name="signature" maxlength="24" placeholder="留空即匿名，也可以写「一位研三学姐」"></label>
  <p class="sub">${{public:"任何人都能看到和转发。",locked:"持有口令的访客可查看。",link:"拿到链接的人可查看及转发。"}[g.scope]}声音可能暴露身份，请只分享自己的经历，避免透露隐私。</p>
  <p class="sub">${identity()}</p>
  <div class="row"><button id="publish" class="btn primary">把这片叶子留下</button></div></form>${back(g.id)}`);
  const tape=recordBox($(".record"),toast);
  cleanup=tape.dispose;
  submit(async data=>{
    const audio=await tape.value();
    if(!audio&&!data.story.trim())throw Error("留一点文字或一段录音吧。");
    const res=await call("write",{...data,...audio,category:Number(data.category),grove:g.id,ticket:key(g.id)});
    if(res.locked)return gate(g.id);
    category=-1;q="";offset=0;
    location.hash="l/"+res.id+"/"+g.id;toast("已留存，等后来的人寄一张纸条。");
  });
}
function sample(){
  sheet("致第一次带实习生的你","示例手记 · 虚构",`<div class="letter">我第一次带实习生，交代完任务总要问一句，“都明白了吗？”他每次都点头，交上来的东西却总差一点。\n\n有天我赶着下班，顺手把上次交付的文件发给他，说，成品大概长这样。\n\n第二天他带着三条特别具体的问题来找我。我才发现，他之前连自己哪儿没听懂都不知道。\n\n后来再带新人，我桌面上就多了一个文件夹，叫“给你看个例子”。</div>
    <div class="sign">一位也在学着带人的前辈</div><div class="row"><a class="btn primary" href="#write">写下我的经验</a></div>${back()}`);
}
const prompts=["你的经验帮到了我。","谢谢你让我少走了一段弯路。","我也走到了你曾经站过的地方。","后来，我有了不一样的答案。"];
async function readLeaf(id,gid,rev){
  const args={id,ticket:key(gid)};
  const r=await call("read",args);
  if(rev!==revision)return;
  if(r.locked)return gate(r.gate);
  const {item:l,grove:g,mine,replied}=r;
  const campus=r.campus?(await import("./campus.js?v=guide1")).campusDetail(r,campusContext(rev)):null;
  if(rev!==revision)return;
  const returnLink=campus?"#school/"+g.id:groupLink(g.id);
  const sound=`<div class="tape"><div class="reels"><i></i><div class="wave">${Array.from({length:36},(_,n)=>`<b style="height:${Math.round(4+19*Math.abs(Math.cos(n*4)*Math.sin(n/5)))}px"></b>`).join("")}</div><i></i></div><div class="center" id="player">正在装入磁带…</div></div>`;
  sheet(campus?.title||"致"+l.recipient,campus?.caption||categories[l.category]+" · "+date(l.created),`${campus?.source||`<div class="center sub"><a href="${groupLink(g.id)}">${esc(g.title)} ↗</a> · ${scopes[g.scope]}</div>`}
  ${l.mime?sound:""}<div class="letter">${esc(l.story)}</div><p class="sign">—— ${esc(l.signature)}</p>
  <div class="row"><button class="text" id="share">${campus?"分享帖子":"分享这片叶子"}</button>
  ${mine||g.owner?`<button class="text warn" id="remove">${campus?"删除帖子":"移除这片叶子"}</button>`:""}
  ${!mine?'<button class="text" id="report">举报</button>':""}</div>
  ${campus?.html||""}<div class="notes center">${mine?'<a class="btn" href="#mine">去我的邮筒看回信</a>':replied?"你的小纸条已寄到。":`<h3>给作者寄一张纸条</h3><form><div class="filters">${prompts.map(p=>`<button type="button" class="chip">${p}</button>`).join("")}</div>
  <textarea name="note" required maxlength="280" aria-label="给作者的纸条" placeholder="后来，我……"></textarea><small>仅作者可见，每人可以匿名寄出一张。</small>
  <div class="row"><button class="btn primary">${icon("mail")}寄出纸条</button></div></form>`}</div>${campus?"":back(g.id)}`);
  campus?.wire();
  bind($("#share"),()=>share("#l/"+l.id+"/"+g.id,campus?.title||"致"+l.recipient));
  bind($("#remove"),async()=>{
    if(!confirm(campus?"删除帖子、录音和收到的纸条？":"永久移除这段经验、录音和收到的纸条？"))return;
    await call("remove",args);location.hash=returnLink;
  });
  report("report",args);
  for(const el of document.querySelectorAll(".notes .chip"))bind(el,()=>{$("textarea").value=el.textContent;$("textarea").focus()});
  if($("form"))submit(async data=>{
    const result=await call("reply",{...args,...data});
    if(result.locked)return gate(result.gate);
    $(".notes").textContent="纸条已经放进作者的邮筒了。";
  });
  if(l.mime){
    const player=$("#player");
    try{
      const blob=await call("listen",args);
      if(!player.isConnected)return;
      const url=URL.createObjectURL(blob);
      player.innerHTML=`<audio controls playsinline src="${url}"></audio><small>录音 · ${duration(l.seconds)}　<a download="录音.${l.mime.split("/")[1]}" href="${url}">保存录音</a></small>`;
      const audio=$("audio");
      audio.onplay=()=>$(".tape")?.classList.add("playing");
      audio.onpause=()=>$(".tape")?.classList.remove("playing");
      cleanup=()=>{audio.pause();URL.revokeObjectURL(url)};
    }catch{player.textContent="磁带暂时读不出来，请刷新再试。"}
  }
}
async function mine(tab,rev,start=0,nid=""){
  const {notes,leaves,groves}=await api.mine(start);
  if(rev!==revision)return;
  if(nid){
    const n=notes.find(n=>n.id===nid);
    if(!n)return sheet("找不到这张纸条","POST",'<a href="#mine">回我的邮筒</a>');
    sheet("有人给你寄来了回信",date(n.created),`<p class="sub">关于「${n.scope==="campus"?"":"致"}${esc(n.recipient)}」</p><div class="letter">${esc(n.note)}</div>
      <div class="row end"><a class="btn" href="#l/${n.leaf}">${n.scope==="campus"?"查看校园原帖":"重温我的经验"}</a><a href="#mine" class="text">回到邮筒</a><button class="text warn" id="discard">删除纸条</button></div>`);
    bind($("#discard"),async()=>{if(confirm("删除这张纸条？")){await call("discard",{id:n.id});location.hash="mine"}});
    if(!n.seen)await call("seen",{id:n.id});
    return;
  }
  const menu=`<div class="tabs">${["收到的纸条","我的经验","我的保留地"].map((s,i)=>`<a class="${i===tab?"active":""}" href="#mine/${i}">${s}</a>`).join("")}</div>`;
  let html,count=0;
  if(tab===0){
    count=notes.length;
    html=notes.map(n=>`<a class="note ${n.seen?"":"unread"}" href="#note/${n.id}/${start}"><small>${date(n.created)} · ${n.scope==="campus"?"":"致"}${esc(n.recipient)}</small><p>${esc(n.note)}</p></a>`).join("")||'<p class="empty">邮筒里还没有回信。<br><a class="text" href="#write">给后来的人留段经验</a></p>';
  }else if(tab===1){
    count=leaves.length;
    html=leaves.map(l=>`<a class="note" href="#l/${l.id}/${l.grove}">${l.scope==="campus"?"":"致"}${esc(l.recipient)}<small>${esc(l.title)} · ${date(l.created)} · ${l.scope==="campus"?"校园公开":scopes[l.scope]}</small></a>`).join("")||'<p class="empty"><a class="text" href="#write">写下第一段经验</a></p>';
  }else{
    html=groves.map(g=>`<a class="note" href="#g/${g.id}">${esc(g.title)}<small>${scopes[g.scope]} · ${g.collecting?"正在征集":"已暂停"} · 邀请与管理 ↗</small></a>`).join("")+'<div class="center">'+createLink+'</div>';
  }
  sheet("我的邮筒","FOREST POST",menu+html+pages(start,count===100)+'<p class="center sub end">'+identity()+'</p>');
  pageButtons(start,n=>mine(tab,rev,n),100);
}
function campusContext(rev){
  return {sheet,bind,submit,share,icon,identity,toast,alive:()=>rev===revision,dispose:fn=>{cleanup=fn}};
}
async function route(){
  const rev=++revision;
  cleanup();cleanup=()=>{};modal.close();scrollTo(0,0);
  const [view,id,arg]=location.hash.slice(1).split("/");
  const landing=!view;
  const brand='<a class="brand" href="../#branches" aria-label="返回枝间"><img src="../assets/branches.svg" width="44" height="50" alt=""><span><span class="brand-cn">枝间</span><span class="brand-en">BRANCHES</span></span></a>';
  $("nav").innerHTML=(landing?brand:`<a class="back" href="#">${icon("back")}保留地</a>`)+`<a href="#mine">${icon("mail")}我的邮筒</a>`;
  main.innerHTML='<div class="sheet center">正在翻开手记…</div>';
  try{
    if(["campus","school","post","ask","answer"].includes(view)){
      const mod=await import("./campus.js?v=guide1");
      if(rev===revision)await mod.openCampus(campusContext(rev),view,id,arg);
    }else if(["g","browse","write"].includes(view)){
      const gid=view==="browse"?"forest":id||"forest";
      if(lastForest!==gid){category=-1;q="";offset=0;lastForest=gid}
      await browse(gid,rev,offset,view==="write");
    }else if(view==="new")create();
    else if(view==="sample")sample();
    else if(view==="groups")await groups(rev);
    else if(view==="l")await readLeaf(id,arg,rev);
    else if(view==="mine")await mine(Number(id)||0,rev);
    else if(view==="note")await mine(0,rev,Number(arg)||0,id);
    else{
      home();category=-1;q="";offset=0;
      if(api.active())api.mine().then(r=>{if(rev===revision&&r.notes.some(n=>!n.seen))$("nav a:last-child").classList.add("dot")}).catch(()=>{});
    }
  }catch(e){
    if(rev!==revision)return;
    sheet("暂时没能打开","FOREST POST",`<p class="center">${esc(e.message)}</p><div class="row end"><button class="btn" id="retry">重试</button><a href="#" class="text">回到入口</a><a href="../#account" class="text">枝间账号</a></div>`);
    bind($("#retry"),route);
  }
}
$(".light").innerHTML=Array.from({length:28},()=>`<i style="left:${Math.random()*100}%;top:${Math.random()*100}%;width:${2+Math.random()*3}px;aspect-ratio:1;animation-delay:-${Math.random()*9}s"></i>`).join("");
addEventListener("hashchange",route);
addEventListener("storage",e=>{if(e.key==="branches.christmas.account")route()});
addEventListener("pagehide",()=>cleanup());
addEventListener("pageshow",e=>{if(e.persisted)route()});
route();
