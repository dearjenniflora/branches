import {api, asMember, postalAccount, keyPattern, ownTrees} from "./client.js?v=20";

// Anonymous mailboxes are local to this browser and edition. No visitor or tree key is used.
const storage = "branches.christmas.return-address";
function localKey() {
  try {
    const saved = localStorage.getItem(storage);
    if (keyPattern.test(saved)) return saved;
  } catch {}
}
function boxes() {
  const account = postalAccount()?.token, guest = localKey();
  return [
    {mode:"account", label:"账号回信", key:account},
    {mode:"guest", label:"本机回信", key:guest}
  ].filter(box=>box.key);
}
export async function sendGreeting(path,body) {
  await asMember("送出祝福", user => api(path+"?return=account", {key:user.token,body}));
  return "树主回信后，登录这个账号，点右上角「我的回信」就能读到。";
}

function paper(title) {
  const old = document.getElementById("post-replies");
  if (old) old.close();
  if (!document.getElementById("reply-style")) {
    const style = document.createElement("style");
    style.id="reply-style";
    style.textContent=`
      #post-replies{box-sizing:border-box;position:fixed;inset:0;width:min(92vw,420px);margin:auto;max-height:86vh;max-height:86dvh;
        padding:22px 19px;overflow:auto;overscroll-behavior:contain;background:linear-gradient(145deg,#203653,#0b172d);
        border:1px solid #cfac72;border-radius:20px;color:#fff1d8;text-align:center;font:15px/1.6 system-ui,sans-serif}
      #post-replies::backdrop{background:#020817b8;backdrop-filter:blur(5px)}
      #post-replies [hidden]{display:none!important}
      #post-replies h2{color:#ffe6b3;font:500 22px/1.5 "Songti SC",serif;letter-spacing:2px;margin:2px 30px 15px}
      #post-replies p{color:inherit;margin:10px 0;line-height:1.75;overflow-wrap:anywhere;white-space:pre-wrap}
      #post-replies small,#post-replies [role=status]{display:block;font:13px/1.7 system-ui;color:#e7d2ac}
      #post-replies button{cursor:pointer;display:inline-flex;justify-content:center;align-items:center;box-sizing:border-box;
        background:none;color:#ffdda2;border:none;font:14px/1.5 system-ui;padding:6px 12px;border-radius:24px;min-height:38px;height:auto}
      #post-replies [data-exit]{position:absolute;top:15px;right:10px;width:42px;font-size:24px}
      #post-replies button[aria-pressed=true],#post-replies [type=submit]{background:#ffdda2;color:#392919;font-weight:600}
      #post-replies [type=submit]{width:100%;min-height:44px;margin-top:12px;font-size:16px}
      #post-replies textarea,#post-replies article,#post-replies details{border-radius:8px;border:1px solid #cda873;box-sizing:border-box;
        color:#482e22;background:linear-gradient(120deg,#fff9ea,#f7e7ca);font:17px/1.75 "Songti SC",serif;text-align:left;width:100%;
        padding:14px;margin:12px 0;overflow-wrap:anywhere;box-shadow:inset 0 0 0 4px #fffaef,inset 0 0 0 5px #cda87375}
      #post-replies textarea{min-height:140px;resize:vertical;display:block}
      #post-replies details small,#post-replies article small{color:#805437}
      #post-replies summary{cursor:pointer;color:#285340;font-weight:600}
      #post-replies details[open] p{animation:unfold-reply .42s ease-out}
      #post-replies details[data-new] summary::after{content:"新";color:#a0302b;border:1px solid;border-radius:50%;padding:2px 4px;margin-left:7px;font-size:11px}
      #post-replies [data-quote]{font-size:13px;max-height:6em;overflow:auto;color:#e6d7c4;text-align:left;border-left:2px solid #dcbd87;padding-left:12px}
      #post-replies [role=status]:empty{display:none}
      @media(prefers-reduced-motion:no-preference){@keyframes unfold-reply{from{opacity:.1;transform:translateY(5px)}}}
    `;
    document.head.append(style);
  }
  const dialog=document.createElement("dialog");
  dialog.id="post-replies";
  dialog.setAttribute("aria-labelledby","return-title");
  dialog.innerHTML=`<button type="button" data-exit aria-label="关闭回信">×</button><h2 id="return-title"></h2>
    <section></section><p role="status"></p>`;
  dialog.querySelector("h2").textContent=title;
  const close=()=>dialog.close();
  dialog.querySelector("[data-exit]").onclick=close;
  const storageChange=event=>{if (!event.key || event.key.endsWith(".account") || event.key===storage) close();};
  const events={popstate:close,pagehide:close,hashchange:close,storage:storageChange};
  for(const [event,handler] of Object.entries(events)) window.addEventListener(event,handler);
  dialog.onclose=()=>{
    for(const [event,handler] of Object.entries(events)) window.removeEventListener(event,handler);
    dialog.remove();
  };
  document.body.append(dialog);
  dialog.showModal();
  return {dialog,box:dialog.querySelector("section"),status:dialog.querySelector("[role=status]")};
}

export function writeReply(treeId,key,message,button) {
  if (!button.isConnected) return;
  const legacyKey = ownTrees()[treeId]?.account ? undefined : key;
  const {dialog,box,status}=paper("给朋友回信");
  const path="trees/"+treeId+"/reply?message="+message.id;
  const sender=message.author==="匿名的朋友"?"匿名的朋友":message.author;
  box.innerHTML=`<small></small><p data-quote></p>
    <form hidden><textarea rows="5" maxlength="360" aria-label="回信内容" required placeholder="谢谢你的祝福，我也想对你说…"></textarea>
    <small>仅寄信人可收取，每封祝福可回复一次。</small><button type="submit">寄出回信 ✦</button></form>
    <button type="button" hidden data-retry>重新取信</button>`;
  box.querySelector("small").textContent="写给 "+sender;
  box.querySelector("[data-quote]").textContent=message.photo_only?"随信寄来了一张照片":message.body;
  const form=box.querySelector("form"), field=form.querySelector("textarea"), submit=form.querySelector("button");
  const retry=box.querySelector("[data-retry]");
  if (!message.can_reply) {
    // No recipient credential exists. Never infer a recipient from a name or visitor ID.
    form.hidden=false;
    form.querySelector("small").textContent="旧信没有回邮地址，无法自动投递。若你知道朋友是谁，可以复制后亲自发给对方。";
    submit.textContent="复制回信";
    form.onsubmit=async event=>{
      event.preventDefault();
      if (!field.value.trim()) { status.textContent="请先写下回信。"; return; }
      try {
        await navigator.clipboard.writeText(field.value.trim());
        status.textContent="已复制。请发给朋友，邮局没有代寄。";
      } catch {
        field.focus(); field.select();
        status.textContent="请长按选中的文字复制，再发给朋友。";
      }
    };
    return;
  }
  function showSent(reply) {
    message.replied=1;
    button.textContent="已回信";
    if (!dialog.open) return;
    dialog.querySelector("h2").textContent="回信已寄出";
    form.hidden=true;
    const page=document.createElement("article");
    page.innerHTML="<small>我的回信</small><p></p>";
    page.querySelector("p").textContent=reply.body;
    box.append(page);
    dialog.scrollTop=0;
    status.textContent="朋友可以在「我的回信」里读到这封信。";
  }
  async function check() {
    retry.hidden=true;
    status.textContent="正在打开信纸…";
    try {
      const {reply}=await api(path,{key});
      if (reply) return showSent(reply);
      form.hidden=false;
      status.textContent="";
    } catch(error) {status.textContent=error.message;retry.hidden=false;}
  }
  retry.onclick=check;
  form.onsubmit=async event=>{
    event.preventDefault();
    const body=field.value.trim();
    if (!body) {status.textContent="写几句话，再寄出吧。";return;}
    if (submit.disabled) return;
    submit.disabled=field.disabled=true;
    status.textContent="正在寄出…";
    try {
      const result=await asMember("寄出回信", user => api(path,{key:user.token,body:{body,legacyKey}}));
      showSent(result.reply);
      if (result.alreadySent) status.textContent="已在别处寄出，原回信已保留。";
    } catch(error) {status.textContent=error.message;submit.disabled=field.disabled=false;}
  };
  check();
}

function inbox(sources,refresh) {
  const {box,dialog,status}=paper("我的回信");
  box.innerHTML=`<nav></nav><div class="letters-list"></div>
    <button type="button" data-more hidden>更早的回信</button>
    <button type="button" data-check>刷新</button><small></small>`;
  const tabs=box.querySelector("nav"), list=box.querySelector(".letters-list"), more=box.querySelector("[data-more]");
  let current,version=0,cursor;
  const buttons=sources.map((source,index)=>{
    const button=document.createElement("button");
    button.textContent=source.label+(source.unread?" · "+source.unread:"");
    button.onclick=()=>load(index);
    tabs.append(button);
    return button;
  });
  tabs.hidden=sources.length===1;
  function letter(row,source) {
    const item=document.createElement("details");
    item.innerHTML="<summary></summary><small></small><p></p><small></small>";
    item.querySelector("summary").textContent="来自 "+(row.name || "树主人")+" 的回信";
    item.querySelector("small").textContent=new Date(row.sent_at).toLocaleString("zh-CN",{month:"long",day:"numeric",hour:"2-digit",minute:"2-digit"});
    item.querySelector("p").textContent=row.body;
    item.lastElementChild.textContent="你寄出的祝福 · "+row.original;
    if(!row.opened) item.dataset.new="";
    item.ontoggle=async()=>{
      if(!item.open || !item.hasAttribute("data-new"))return;
      try {
        await api("replies?return="+source.mode,{key:source.key,body:{id:row.id}});
        delete item.dataset.new;
        source.unread=Math.max(0,(source.unread||0)-1);
        buttons[sources.indexOf(source)].textContent=source.label+(source.unread?" · "+source.unread:"");
      }catch {status.textContent="已打开，暂时没能同步已读状态。";}
    };
    list.append(item);
  }
  async function load(index,before) {
    const token=++version;
    const source=sources[index];
    current=index;
    if (!before) list.replaceChildren();
    more.hidden=true;
    buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(index===i)));
    box.lastElementChild.textContent=source.mode==="guest"?"在寄信时的浏览器收信，请保留本机数据。":"登录同一账号，可以跨设备收取回信。";
    status.textContent="正在取信…";
    try {
      const data=await api("replies?return="+source.mode+(before?"&before="+before:""),{key:source.key});
      if(token!==version || !dialog.open)return;
      data.letters.forEach(row=>letter(row,source));
      status.textContent=list.children.length?"":"还没有回信。等树主人回信，就来这里拆开吧。";
      cursor=data.nextBefore;
      more.hidden=!cursor;
    } catch(error){if(token===version)status.textContent=error.message;}
  }
  more.onclick=()=>load(current,cursor);
  box.querySelector("[data-check]").onclick=()=>load(current);
  dialog.addEventListener("close",refresh,{once:true});
  load(Math.max(0,sources.findIndex(source=>source.unread)));
}

export function mountReplies(bar) {
  if(!bar || bar.querySelector(".my-replies")) return;
  const button=document.createElement("button");
  button.type="button"; button.className="my-replies";
  button.style.cssText="grid-area:2/2;justify-self:end;align-self:center;display:inline-flex;align-items:center;background:none;color:#ffdb97;font:500 14px system-ui;border:0;min-height:36px;padding:0 2px;cursor:pointer";
  let sources=[], pending=false;
  async function refresh() {
    if (!bar.isConnected || pending) return;
    sources=boxes();
    if(!sources.length){button.remove();return;}
    pending=true;
    if(!button.isConnected){
      button.textContent="✉ 我的回信";
      bar.append(button);
    }
    if (document.hidden) { pending=false; return; }
    await Promise.all(sources.map(async source=>{
      try {source.unread=(await api("replies?summary=1&return="+source.mode,{key:source.key})).unread;} catch {}
    }));
    const count=sources.reduce((sum,s)=>sum+(s.unread||0),0);
    button.textContent="✉ 我的回信"+(count?" · "+count+" 封未读":"");
    pending=false;
  }
  button.onclick=()=>{
    const current=boxes();
    if(!current.length) return refresh();
    for(const box of current) box.unread=sources.find(entry=>entry.key===box.key)?.unread;
    inbox(current,refresh);
  };
  refresh();
  if (!button.isConnected) return;
  const controller=new AbortController();
  const timer=setInterval(()=>{
    if(!bar.isConnected || !button.isConnected){clearInterval(timer);controller.abort();return;}
    if(!document.querySelector("dialog[open]"))refresh();
  },60000);
  for(const event of ["pageshow","visibilitychange"])window.addEventListener(event,refresh,{signal:controller.signal});
  window.addEventListener("storage",event=>{
    if (!event.key || event.key.endsWith(".account") || event.key===storage) refresh();
  },{signal:controller.signal});
}
