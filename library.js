// Private data lives only for this view. Only read markers are persisted for received mail.
let desk;
const sections = [
  ["invites", "我的邀请", "M3 6h18v13H3z M3 6l9 7 9-7"],
  ["joined", "我的参与", "M3 18l2-5L16 2l5 5L10 18l-7 2z M13 5l5 5"],
  ["saved", "我的收藏", "M6 4h12v17l-6-4-6 4z"],
  ["rights", "会员与权益", "M3 8l4-4h10l4 4-9 13z M3 8h18M8 8l4 13 4-13"],
  ["orders", "购买记录", "M5 3h14v18l-4-2-3 2-3-2-4 2z M9 9h6M9 13h6"],
  ["settings", "账号与隐私", "M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8 12l3 3 5-6"]
];

function disposePersonalPage() {
  desk?.dialog?.close();
  desk = null;
}

function libraryView(view) {
  const mail = view === "inbox";
  desk = {mail, section:"invites", filter:"all", rows:[], more:[], seq:0};
  return `${navbar()}<main class="page"><div class="shell personal ${mail ? "postbag" : "profile"}">
    ${mail ? `<header class="library-head"><h1>收件箱</h1>
      <button class="desk-action" onclick="refreshLibrary()">${icon("M20 4v6h-6 M20 10a8 8 0 1 0 0 5",16)} 刷新</button></header>
      <div id="mailFilters" class="mail-filters"></div>` :
      `<aside class="profile-menu"><div id="profileName"></div>
        <nav aria-label="个人中心">${sections.map(([key,title,path]) =>
          `<button data-section="${key}" onclick="changeSection('${key}')">${icon(path,19)}${title}</button>`).join("")}</nav>
      </aside>`}
    <section class="desk-body"><div id="deskHead"></div>
      <div id="libraryList" aria-live="polite">正在整理…</div></section>
  </div></main>`;
}

function changeSection(section) {
  desk.section = section;
  refreshPersonalPage();
}

function profileKey(name) {
  return "branches.profile." + (currentUser()?.username || "-guest") + "." + name;
}

function profileSummary() {
  const user = currentUser();
  const name = read(profileKey("name"), "") || (user?.username?.startsWith("朋友·") ? "枝间的朋友" : user?.username) || "访客";
  return `<div class="profile-summary"><span class="avatar">${escapeHTML(Array.from(name)[0])}</span>
    <div><strong>${escapeHTML(name)}</strong>${accountLink()}</div></div>`;
}

function emptyDesk(title, text, link = "", action = "") {
  return `<div class="quiet">${keepsake("lantern")}<h2>${title}</h2><p>${text}</p>
    ${link ? `<a class="btn btn-primary" href="${link}">${action} →</a>` : ""}</div>`;
}

function listLink(href, title, note, kind = "letter") {
  return `<a class="library-row" href="${escapeHTML(href)}">${keepsake(kind)}
    <span><b>${escapeHTML(title)}</b><small>${escapeHTML(note)}</small></span>
    <span aria-hidden="true">↗</span></a>`;
}

function localSettings() {
  return `<div class="paper-panel">
    <h2>我的账号</h2>${accountLink()}
    <form onsubmit="saveNickname(event)"><label for="nickname">本机昵称</label>
      <div class="desk-input"><input id="nickname" maxlength="20" value="${escapeHTML(read(profileKey("name"), ""))}" placeholder="仅自己可见">
      <button class="btn btn-secondary">保存</button></div></form>
    <h2>隐私</h2><p>昵称、已读标记和参与链接仅保存在当前浏览器。匿名提问时不会发送你的登录信息。共用设备用完后记得退出账号。</p>
    <button class="desk-action" onclick="clearJoined()">清除本机保存的参与链接</button>
    <h2>偏好设置</h2><label class="check-line"><input type="checkbox" onchange="togglePreviews(this)" ${hidePreview() ? "checked" : ""}> 隐藏收件箱的消息预览</label>
    <a href="#archive" class="desk-action">旧版收藏与记录 ↗</a></div>`;
}

function saveNickname(event) {
  event.preventDefault();
  write(profileKey("name"), event.target.querySelector("input").value.trim());
  refreshPersonalPage();
  showToast("本机昵称已保存。");
}
function hidePreview() { return read(profileKey("hidePreview"), false); }
function togglePreviews(input) { write(profileKey("hidePreview"), input.checked); }
function clearJoined() {
  if (!confirm("移除本机保存的参与链接？已送出的内容不受影响。")) return;
  write(profileKey("links"), []);
  showToast("参与链接已清除。");
}

function saveFavourite(slug) {
  const saved = new Set(savedBranchSlugs());
  if (saved.has(slug)) saved.delete(slug);
  else saved.add(slug);
  write(STORAGE.saved, [...saved]);
  refreshPersonalPage();
}

function favouriteList() {
  const saved = new Set(savedBranchSlugs());
  const items = socialBranches.slice();
  return `<p class="desk-hint">收藏常用的邀请方式，方便下次再来。</p>` +
    items.sort((a,b) => Number(saved.has(b.slug))-Number(saved.has(a.slug))).map(b =>
      `<div class="favourite">${listLink("#branch/"+b.slug,b.displayName,b.summary,b.slug===BOX_BRANCH?"letter":"lantern")}
        <button aria-label="收藏${b.displayName}" aria-pressed="${saved.has(b.slug)}" onclick="saveFavourite('${b.slug}')">${icon("M12 2l3 7 7 .5-5 5 1.5 7-6.5-3.8-6.5 3.8L7 14.5l-5-5L9 9z",22)}</button></div>`).join("") +
      '<a class="desk-action" href="#archive">查看旧版收藏 ↗</a>';
}

function joinedLinks() {
  return read(profileKey("links")).filter(link => /^#box\/[a-z2-7]{8}$|^\.\/christmas\/\?t=[a-f0-9-]{36}$/.test(link.href));
}

function saveParticipation(event) {
  event.preventDefault();
  const input = event.target.querySelector("input");
  let url;
  try { url = new URL(input.value.trim(),location.href); } catch {}
  const valid = url && [location.origin,"https://branches.dearjenniflora.com"].includes(url.origin);
  const id = valid && url.searchParams.get("t");
  const box = valid && /^#box\/[a-z2-7]{8}$/.test(url.hash);
  if (!box && !(valid && /\/christmas\/?$/.test(url.pathname) && /^[a-f0-9-]{36}$/.test(id))) {
    return showToast("请粘贴公开的提问或圣诞邀请链接。");
  }
  const href = box ? url.hash : "./christmas/?t=" + id;
  const name = event.target.querySelector("[name=label]").value.trim();
  const entry = {href, title:name || (box ? "匿名提问箱" : "圣诞邮局"), time:Date.now()};
  write(profileKey("links"),[entry,...joinedLinks().filter(row => row.href !== href)]);
  refreshPersonalPage();
}

async function syncedTickets(mail=false) {
  if(!currentUser()&&!ticketEntries().length)return [];
  return (await import("./one-thing/mail.js?v=2")).tickets(mail);
}
async function lakeEntries(manage) {
  const things=(await syncedTickets()).filter(a=>a.role===(manage?"m":"r")).map(a=>
    listLink("./one-thing/#"+a.role+"/"+a.id,(a.name||(manage?"我":"朋友"))+"的 2027",manage?"一件小事 · 看纸条，写回信":"一件小事 · 查看回信"));
  const rows = read("branches.lake.list", []);
  if (!Array.isArray(rows)) return things;
  return things.concat(rows.filter(r => r?.manage === manage && /^[a-f0-9]{32}$/.test(r.id) && typeof r.q === "string")
    .map(r => listLink("./echo-lake/#"+(manage?"m/":"q/")+r.id,r.q,"回音湖 · 仅本机","lantern")));
}

async function joinedView() {
  return `<div class="paper-panel"><h2>朋友的邀请</h2>
    <p>自愿保存公开邀请链接，方便下次回来。仅此浏览器可见。</p>
    <form onsubmit="saveParticipation(event)"><input required aria-label="公开邀请链接" placeholder="粘贴朋友发来的公开链接" autocomplete="off">
      <div class="desk-input"><input name="label" aria-label="备注" placeholder="备注（选填）" maxlength="48"><button class="btn btn-secondary">保存链接</button></div></form>
    ${joinedLinks().map(row => listLink(row.href,row.title,new Date(row.time).toLocaleDateString("zh-CN"),row.href.startsWith("#")?"letter":"lantern")).join("")}
    ${(await lakeEntries(false)).join("")}
    <h2>匿名回执</h2><p>仅按需查询此浏览器最近的提问进度，不关联账号。共用设备请注意隐私。</p>
    <div id="receipts"><button class="desk-action" onclick="loadReceipts(this)">查看本机提问回执 ↗</button></div></div>`;
}

async function loadReceipts(button) {
  const host = button.parentElement;

  button.disabled = true;
  try {
    // Each box has its own random key. Never send these keys together or with a session.
    const ids = Object.keys(localStorage)
      .filter(k => k === "branches.question-box-visitor" || /^branches\.visitor\.[a-z2-7]{8}$/.test(k))
      .map(k => localStorage.getItem(k)).filter(id=>/^[a-f0-9]{32}$/.test(id));
    const receipts = [];
    for (let i=0; i<ids.length && host.isConnected; i+=3) {
      const results = await Promise.all(ids.slice(i,i+3).map(submitterId => questionBoxRequest("receipts",{submitterId})));
      for (const result of results) receipts.push(...result.receipts);
    }
    receipts.sort((a,b)=>localDate(b.created_at)-localDate(a.created_at));
    if (!host.isConnected) return;
    host.innerHTML = '<button class="desk-action" onclick="refreshPersonalPage()">收起回执</button>' +
      (receipts.map(q => listLink("#box/"+q.box_id,q.title,
        formatWhen(q.created_at) + " · " + (q.status==="answered" ? "已回复　" + q.answer : "等待回复"))).join("") || "<p>此浏览器还没有提问回执。</p>");
  } catch { button.disabled=false; showToast("回执暂时无法读取。"); }
}

async function myTrees() {
  if (!Object.keys(read("branches.christmas.trees",{}) || {}).length) return [];
  const client = await loadChristmasClient();
  return client.savedTrees().map(([id,tree]) => ({...tree,id,client}));
}

async function purchaseView(section) {
  const trees = await myTrees();
  const orders = await Promise.all(trees.map(async tree => {
    const path = "trees/"+tree.id+"/";
    const [album,owner] = await Promise.all([
      tree.client.api(path+"album-status",{key:tree.key}),
      tree.client.api(path+"owner",{key:tree.key})
    ]);
    const title = tree.name+"的圣诞树";
    const link = "./christmas/?owner="+tree.id;
    return (album.unlocked ? listLink(link,"祝福册导出",title+" · 已解锁","lantern") : "") +
      (owner.paid ? listLink(link,"圣诞纪念页",title+" · 已解锁","lantern") : "");
  }));
  const entries = orders.join("");
  if (section==="orders") return `<p class="desk-hint">这里显示可核验的圣诞邮局解锁记录。兑换码与支付明细请在原购买渠道查看。</p>` +
    (entries || emptyDesk("暂无购买记录","这里会保留你已解锁的内容。"));
  return `<div class="paper-panel"><h2>枝间会员</h2><p>会员暂未开放。创建邀请、接收祝福和匿名提问都可以免费使用。</p>
    <h2>已解锁的权益</h2>${entries || "<p>暂无可核验的权益。</p>"}
    <a class="desk-action" href="#branch/${WISH_TREE_BRANCH}">前往心愿圣诞树查看本机兑换权益 ↗</a></div>`;
}

async function inviteView() {
  const source = currentUser() ? questionBoxRequest("mine").then(data=>data.boxes) : Promise.resolve([]);
  const [boxes,trees,books,forest] = await Promise.allSettled([source,myTrees(),impressionClient.books(),reserveClient.mine()]);
  const list = boxes.value || [];
  const rows = list.map(box=>listLink(manageHash(box.id),box.title,
    "匿名提问箱 · " + (box.is_open ? (box.pending ? box.pending+" 个待回复" : "接收中") : "已暂停")));
  for (const box of guestBoxes()) {
    if (!list.some(b => b.id===box.id)) rows.push(listLink(manageHash(box.id,box.ownerToken),box.title,"匿名提问箱 · 仅本机"));
  }
  for (const b of books.value || []) rows.unshift(listLink("./impressions/#book/"+b.id,b.name+(b.kind==="graduation"?"的毕业册":"的年末印象簿"),b.year+(b.kind==="graduation"?" 届 · ":" · ")+(currentUser()?"已同步":"仅本机")));
  for (const g of forest.value?.groves || []) rows.unshift(listLink("./reserve/#g/"+g.id,g.title,"人类经验保留地 · "+(g.collecting?"征集中":"已暂停")));
  if (forest.status==="rejected") rows.push(retryPanel());
  rows.push(...await lakeEntries(true));
  for (const tree of trees.value || []) rows.push(listLink("./christmas/?owner="+tree.id,tree.name+"的圣诞树",
    "圣诞邮局 · "+(tree.account?"已同步":"仅本机"),"lantern"));
  if (books.status==="rejected" || boxes.status==="rejected" || trees.status==="rejected") rows.push(retryPanel());
  return rows.join("") || emptyDesk("从一封邀请开始","和朋友一起，留下值得珍藏的小事。","#branches","去发现");
}

function retryPanel() {
  return '<p class="desk-hint">部分内容暂未加载。<button class="desk-action" onclick="refreshPersonalPage()">重新加载</button></p>';
}

async function refreshPersonalPage() {
  const root = document.getElementById("libraryList");
  if (!root || !desk) return;
  const page = desk, seq = ++page.seq;
  const user = currentUser()?.token;
  if (page.user !== user) {
    page.dialog?.close();
    page.rows = [];
    page.user = user;
    root.textContent = "正在整理…";
  }
  if (page.mail) return loadInbox(page,seq);
  const section = page.section;
  document.getElementById("profileName").innerHTML = profileSummary();
  for (const el of app.querySelectorAll("[data-section]")) el.setAttribute("aria-pressed",el.dataset.section === section);
  document.getElementById("deskHead").innerHTML = `<div class="library-head"><h1>${sections.find(s=>s[0]===section)[1]}</h1>
    ${section==="invites"?'<a href="#branches" class="desk-action">新建邀请 ＋</a>':""}</div>`;
  root.textContent = "正在整理…";
  let html;
  try {
    if (section==="invites") html = await inviteView();
    else if (section==="saved") html = favouriteList();
    else if (section==="joined") html = listLink("./reserve/#mine/1","我的经验","人类经验保留地 · 看投稿与纸条") + await joinedView();
    else if (section==="settings") html = localSettings();
    else html = await purchaseView(section);
  } catch { html = retryPanel(); }
  if (desk===page && page.seq===seq && user===currentUser()?.token) root.innerHTML=html;
}

function localDate(value) {
  if (value instanceof Date) return value;
  return new Date(value.includes("T") ? value : value.replace(" ","T")+"Z");
}
function formatWhen(value) {
  return localDate(value).toLocaleString("zh-CN",{month:"long",day:"numeric",hour:"2-digit",minute:"2-digit"});
}
function dayHeading(date) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate()-1);
  if (date.toDateString()===today.toDateString()) return "今天";
  if (date.toDateString()===yesterday.toDateString()) return "昨天";
  return date.toLocaleDateString("zh-CN",{year:"numeric",month:"long",day:"numeric"});
}

function questionMessage(q, box = null) {
  const id = q.box_id || box.id;
  return {type:"question", key:"q/"+q.id, id:q.id, title:q.title || box.title, text:q.content,
    pending:q.status==="pending", answer:q.answer, date:localDate(q.created_at),
    href:manageHash(id,box?.ownerToken), seen: q.status==="answered" || read("branches.seen."+q.id,false)};
}

async function accountMessages(before) {
  const data = await questionBoxRequest("inbox",{before});
  return {rows:data.questions.map(q=>questionMessage(q)),next:data.nextBefore ? ()=>accountMessages(data.nextBefore) : null};
}
async function guestMessages(box) {
  const data = await questionBoxRequest("adminList",{boxId:box.id,ownerToken:box.ownerToken});
  return {rows:data.questions.map(q=>questionMessage(q,box))};
}
async function treeMessages(tree,before) {
  const result = await tree.client.api("trees/"+tree.id+"/owner"+(before?"?before="+before:""),{key:tree.key});
  const store = "branches.christmas.mail."+tree.id;
  const seen = new Map(read(store,{})?.entries || []);
  const rows = result.messages.map(msg=>({
    type:"post",key:"p/"+tree.id+"/"+msg.id,id:msg.id,store,seen:seen.get(msg.id),
    title:msg.author+" 的圣诞祝福",text:msg.eve_card ? "有一封信等你翻开祝福册。" : msg.body,
    inBook:!!msg.eve_card,photo:msg.has_photo,tree,
    href:"./christmas/?owner="+tree.id+"&book=1",date:localDate(msg.created_at)
  }));
  return {rows,next:result.nextBefore ? ()=>treeMessages(tree,result.nextBefore) : null};
}

async function impressionMail(book,before) {
  const result = await impressionClient.request("read",{id:book.id,before});
  return {rows:result.cards.map(c=>({
    type:"impression",graduate:book.kind==="graduation",key:"imp/"+c.id,id:c.id,seen:impressionClient.seen(c.id),
    title:c.name+" 写给你的印象",text:"初印象　"+c.first+"\n\n现印象　"+c.now+(c.wish?"\n\n毕业赠言　"+c.wish:""),
    date:localDate(c.created_at),pending:!c.replied,href:"./impressions/#book/"+book.id+"/"+c.id
  })),next:result.before ? ()=>impressionMail(book,result.before) : null};
}
async function loadInbox(page,seq,append=false) {
  const tasks = [];
  if (append) tasks.push(...page.more);
  else {
    if (currentUser()) tasks.push(()=>accountMessages());
    if (reserveClient.active()) tasks.push(()=>reserveClient.inbox());
    try {
      for (const ticket of await syncedTickets(true)) tasks.push(async()=> (await import("./one-thing/mail.js?v=2")).inbox(ticket));
    } catch {tasks.push(()=>Promise.reject(new Error("无法读取小事")));}
    try {
      for (const book of await impressionClient.books()) tasks.push(()=>impressionMail(book));
    } catch (error) { tasks.push(()=>Promise.reject(error)); }
    for (const box of guestBoxes()) tasks.push(()=>guestMessages(box));
    try {
      for (const tree of await myTrees()) tasks.push(()=>treeMessages(tree));
    } catch (error) { tasks.push(()=>Promise.reject(error)); }
  }
  if (desk !== page || seq !== page.seq) return;
  const result = await Promise.allSettled(tasks.map(next=>next()));
  if (desk !== page || seq !== page.seq) return;
  if (page.user !== currentUser()?.token) return refreshIdentity();
  const unique = new Map(append ? page.rows.map(row=>[row.key,row]) : []);
  page.failed = result.some(r=>r.status==="rejected");
  page.more = [];
  for (const r of result) {
    if (!r.value) continue;
    for (const row of r.value.rows) if (!unique.has(row.key)) unique.set(row.key,row);
    if (r.value.next) page.more.push(r.value.next);
  }
  page.rows = [...unique.values()].sort((a,b)=>b.date-a.date);
  showLetters();
}

function filterLetters(tab) {
  desk.filter = tab;
  showLetters();
}

function markOpened(row) {
  row.seen = true;
  try {
    if (row.type==="impression") impressionClient.mark(row.id);
    else if (row.type==="question") write("branches.seen."+row.id,true);
    else {
      const mailbox = read(row.store,{}) || {};
      const marks = new Map(mailbox.entries || []);
      marks.set(row.id,true);
      write(row.store,{...mailbox,entries:[...marks]});
    }
  } catch { showToast("此浏览器无法保存已读状态。"); }
}

function showLetters() {
  const {rows,filter,more,failed} = desk;
  const unseen = rows.filter(row=>!row.seen).length;
  const pending = rows.filter(row=>row.pending).length;
  const tabs=[["all","全部",rows.length],["new","未读",unseen],["pending","待回复",pending]];
  document.getElementById("mailFilters").innerHTML=tabs.map(([key,name,count])=>
    `<button aria-pressed="${filter===key}" onclick="filterLetters('${key}')">${name}<small>${count}</small></button>`).join("");
  let day="",html="";
  rows.forEach((row,i)=>{
    if (filter==="new" && row.seen || filter==="pending" && !row.pending) return;
    const title=dayHeading(row.date);
    if (title!==day) {day=title;html+=`<h2 class="day">${day}</h2>`;}
    const box=row.type==="question";
    const impression=row.type==="impression";
    const label=row.type==="reserve"?"人类经验保留地":impression ? (row.graduate?"毕业册":"年末印象簿") : box||row.type==="thing" ? row.title : "圣诞邮局";
    const preview=hidePreview() ? (row.type==="reserve"?"收到一张纸条":impression?"收到一份印象":row.type==="thing"?"收到一件小事的来信":box?"收到一个匿名问题":"收到一份圣诞祝福") : row.text;
    html+=`<button class="mail-row ${row.seen?"":"unread"}" onclick="openLetter(${i})">
      <span class="mail-stamp">${keepsake(box?"letter":"lantern")}</span>
      <span class="mail-copy"><span class="mail-source">${!row.seen?'<i aria-label="未读"></i>':""}
        <b>${escapeHTML(label)}</b>${impression?`<small>${row.pending?"待回填":"已互填"}</small>`:box?`<small>${row.pending?"待回复":"已回复"}</small>`:""}</span>
        <span class="excerpt">${escapeHTML(preview)}</span></span>
      <time>${row.date.toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit",hour12:false})}</time></button>`;
  });
  if (!html && !failed) html=rows.length ? emptyDesk(filter==="pending"?"没有待回复的消息":"来信都读完了","可以回到「全部」重温来信。") :
    emptyDesk("还没有来信","发一封邀请，等朋友的回应。","#branches","去发现");
  document.getElementById("libraryList").innerHTML = (failed?retryPanel():"")+html+
    (more.length?'<button class="desk-action" onclick="this.disabled=true; loadInbox(desk,++desk.seq,true)">加载更早的来信 ↓</button>':"");
}

async function openLetter(i) {
  const row=desk.rows[i];
  if (!row) return;
  if (row.inBook || row.type==="reserve" || row.type==="thing") return location.assign(row.href);
  const dialog=document.createElement("dialog");
  desk.dialog=dialog;
  dialog.className="opened-letter";
  dialog.setAttribute("aria-label","阅读来信");
  dialog.innerHTML=`<button aria-label="关闭" class="close-mail" onclick="this.closest('dialog').close()">×</button>
    ${keepsake(row.type==="post"?"lantern":"letter")}
    <h2>${escapeHTML(row.title)}</h2><small>${formatWhen(row.date)}</small>
    <p>${escapeHTML(row.text)}</p>${row.answer ? `<blockquote>${escapeHTML(row.answer)}</blockquote>`:""}
    <div class="mail-photo"></div>
    <a class="btn btn-primary" href="${escapeHTML(row.href)}">${row.type==="impression"?(row.pending?"去回填":row.graduate?"翻阅毕业册":"翻阅印象簿"):row.pending?"去回复":row.type==="post"?"翻阅祝福册":"查看回答"} →</a>`;
  document.body.append(dialog);
  let photoURL;
  dialog.onclose=()=>{
    if (photoURL) URL.revokeObjectURL(photoURL);
    if (desk?.dialog === dialog) desk.dialog=null;
    dialog.remove();
  };
  dialog.querySelector("a").onclick=()=>{
    if (row.type==="question") state.letterTarget = {boxId:row.href.split("/")[1],id:row.id};
    dialog.close();
  };
  dialog.showModal();
  markOpened(row);
  showLetters();
  if (row.photo) {
    const host=dialog.querySelector(".mail-photo");
    host.textContent="正在取照片…";
    try {
      const blob=await row.tree.client.api("trees/"+row.tree.id+"/photo?message="+row.id,{key:row.tree.key,photo:true});
      if (!dialog.open) return;
      const img=new Image();
      photoURL=URL.createObjectURL(blob);
      img.src=photoURL; img.alt="来信照片";
      host.replaceChildren(img);
    } catch {host.textContent="暂时无法查看照片，请稍后再试。";}
  }
}
