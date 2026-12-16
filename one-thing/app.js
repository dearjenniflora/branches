import {archive,api,valid,secret,credential,storeKey,remember,forget,parseNote,story,seen} from './mail.js?v=1';
import {demo,draw,images,palettes,prompts,state} from './card.js?v=1';
const $=s=>document.querySelector(s),box=$('section'),main=$('main'),dlg=$('dialog'),card=$('canvas');
const url=location.origin+location.pathname;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const clean=s=>s.replace(/\s+/g,' ').trim();
let timer,rev=0,active=null;
const toast=s=>{clearTimeout(timer);$('#msg').textContent=s;timer=setTimeout(()=>$('#msg').textContent='',4000)};
const act=(id,label,style='secondary')=>`<button id="${id}" class="${style}">${label}</button>`;
const buttons=(...items)=>'<div class="actions">'+items.join('')+'</div>';
const tag=t=>'<div class="tag">✷　'+t+'</div>';
const back='<a class="secondary" href="#mine">返回我的 2027</a>';
function goto(hash){if(location.hash===hash)route();else location.hash=hash}
function show(screen,html,n=null){
 main.dataset.screen=screen;box.innerHTML=html;draw(n);window.scrollTo(0,0);
}
function listen(id,fn){
 const el=$('#'+id);if(!el)return;
 el.onclick=async()=>{
  const controls=box.querySelectorAll('button,input,textarea');
  controls.forEach(e=>e.disabled=true);
  try{await fn()}catch(e){toast(e.message)}finally{controls.forEach(e=>e.disabled=false)}
 }
}
function dialog(title,html){
 $('dialog h2').textContent=title;$('#content').innerHTML=html;dlg.showModal()
}
$('#close').onclick=()=>dlg.close();
dlg.onclose=()=>$('#content').replaceChildren();
async function copy(link){
 try{await navigator.clipboard.writeText(link);toast('已复制')}catch{
  dialog('长按复制链接','<input readonly>');$('dialog input').value=link;$('dialog input').select()
 }
}
function poster(name){
 const image=card.toDataURL();
 dialog('长按保存图片','<img alt="票面"><a download="'+name+'.png">下载图片 ↓</a>');
 $('dialog img').src=image;$('dialog a').href=image;
}
function safety(a){
 return '<details><summary>备份私人入口</summary><p>换手机或清理缓存后，可用私人链接找回。持有者可以'+(a.role==='m'?'查看所有纸条、回信和删除邀请':'查看你的纸条和回信')+'，请只存给自己。</p>'+act('backup','复制私人链接','link')+'</details>'
}
function backup(a){
 listen('backup',()=>copy(url+'#restore/'+a.role+'/'+a.id+'/'+a.key))
}
function idea(write=false){
 return `<div class="idea"><div class="row"><span id="number"></span>${act('next','↻ 换个脑洞','link')}</div>
 <span id="idea" aria-live="polite"></span>${write?act('use','用这句 ↓','link'):''}</div>`
}
function bindIdea(write=false){
 function refresh(){
  $('#number').textContent=(write?'没想好？试试这句':'票面示例')+' · '+String(state.hint+1).padStart(2,'0')+' / '+prompts.length;
  $('#idea').textContent=prompts[state.hint];draw()
 }
 refresh();
 listen('next',()=>{state.hint=(state.hint+1)%prompts.length;refresh()});
 if(write)$('#use').onclick=()=>{$('#task').value=prompts[state.hint];$('#task').focus()}
}
function create(){
 Object.assign(state,{owner:'',hint:0,art:1,url:''});
 show('invite',`<div class="intro">${tag('人生支线票　 /　2027')}<h1>明年，想让你给我<br><mark>加点戏。</mark></h1></div>
 ${idea()}<label for="owner">我的署名</label><input id="owner" maxlength="10" placeholder="留空也可以">
 <div class="label">选个票色</div><div class="styles">${palettes.map((s,i)=>`<button data-art="${i+1}" aria-pressed="${i===0}"><i style="background:${s[0]}"></i>${s[5]}</button>`).join('')}</div>
 ${buttons(act('create','生成我的邀请票 →','primary'))}
 <small style="margin-top:13px">朋友扫码留一件小事，等你做了，就把故事寄回给 TA。</small>
 <a class="secondary" href="#sample">偷看一封回信 ↗</a>`);
 bindIdea();
 $('#owner').oninput=e=>{state.owner=clean(e.target.value);draw()};
 document.querySelectorAll('[data-art]').forEach(b=>b.onclick=()=>{state.art=Number(b.dataset.art);draw();document.querySelectorAll('[data-art]').forEach(el=>el.setAttribute('aria-pressed',el===b))});
 listen('create',async()=>{
  const seq=rev,a={role:'m',key:secret()};
  const name=state.owner;
  const {id}=await api(a,'create',{text:JSON.stringify(['thing1',name,state.art,state.hint])});
  a.id=id;
  if(!remember(a,name))toast('浏览器未保存，请立即备份私人入口。');
  if(seq===rev)goto('#m/'+id+'/share')
 })
}
function share(a){
 show('share',tag('公开邀请票')+'<h1>把这张票发给朋友</h1><p>朋友扫码或打开邀请链接就能写纸条。收到的小事和寄出的回信，仅你和对应的朋友可见。</p>'+
 buttons(act('save','保存邀请图','primary'),act('copy','复制邀请链接','outline'))+
 '<a class="secondary" href="#m/'+a.id+'">查看收到的纸条 →</a>'+safety(a));
 listen('save',()=>poster('2027一件小事'));listen('copy',()=>copy(state.url));backup(a)
}
function mine(){
 const entries=archive();
 show('list',tag('收下的纸条　 /　等候的回信')+'<h1>我的 2027</h1>'+
 (entries.length?entries.map(a=>`<a class="note" href="#${a.role}/${a.id}"><span>${a.role==='m'?'收纸条':'读回信'} ↗</span><small>${a.role==='m'?'我发起的':'我参与的'} · ${new Date(a.when).toLocaleDateString()}</small><b>${esc(a.name||(a.role==='m'?'我':'朋友'))} 的 2027</b></a>`).join(''):'<p>这个浏览器还没有保存邀请或回信。换过设备的话，可以打开备份的私人链接。</p>')+
 '<a href="#new" class="secondary">发一张新邀请 ＋</a><a href="#sample" class="secondary">看回信示例 ↗</a>',demo)
}
function write(a){
 show('write',tag('给 '+esc(state.owner||'朋友')+' 的 2027')+'<h1>你来给我加点戏！</h1><p>留一件你想让我做的小事。等我做了，就把那天的故事寄给你。</p>'+idea(true)+
 '<label for="task">你想安排的小事</label><textarea maxlength="48" id="task" placeholder="脑洞不限，48 字以内"></textarea><label for="from">你的名字</label><input id="from" maxlength="10" placeholder="留空就匿名"><small>仅对方可见。匿名也能在此浏览器收回信。</small>'+
 buttons(act('leave','寄出纸条，等 TA 回信','primary'))+'<a class="secondary" href="#new">我也想发邀请</a>');
 bindIdea(true);
 listen('leave',async()=>{
  const seq=rev,task=clean($('#task').value),from=clean($('#from').value),name=state.owner;
  if(!task)return toast('先写一件小事吧。');
  storeKey(a);
  try{await api(a,'answer',{text:JSON.stringify(['ticket1',task,from]),shared:false})}catch(e){if(e.status!==409)throw e}
  if(!remember(a,name))toast('浏览器未保存，请立即备份私人入口。');
  if(seq===rev)goto('#r/'+a.id)
 })
}
function manage(a,notes){
 show('list',tag('我收到的小事')+'<h1>'+esc(state.owner||'我')+'的 2027</h1>'+
 (notes.length?'<p>挑你想做的小事。做完回来写封信，朋友就能读到后续。</p>':'<p>还没有纸条。发出邀请，等朋友给你安排一件小事。</p>')+
 notes.map(n=>`<a class="note" href="#m/${a.id}/${n.id}"><span>${n.replies?'看回信':'我做了，写回信'} ↗</span><small>来自 ${esc(n.from)}</small><b>${esc(n.task)}</b></a>`).join('')+
 buttons(act('share','分享邀请票','primary'),act('refresh','刷新纸条','outline'))+safety(a)+back+
 '<details><summary>管理邀请</summary>'+act('remove','删除邀请及所有纸条与回信','danger')+'</details>');
 listen('share',()=>goto('#m/'+a.id+'/share'));listen('refresh',route);backup(a);
 listen('remove',async()=>{if(confirm('确定永久删除这张邀请、所有纸条和回信？朋友也将无法再查看。')){await api(a,'remove');forget(a);goto('#mine')}})
}
function compose(a,n){
 seen(a,n);
 show('reply',tag('只寄给 '+esc(n.from))+'<h1>那天发生了什么？</h1><blockquote>'+esc(n.task)+'</blockquote>'+
 '<label for="story">写下故事</label><textarea id="story" rows="4" maxlength="90" placeholder="还记得你留的那张纸条吗？今天……"></textarea><small>寄出后，对方就能在枝间收件箱读到这封信。</small>'+
 buttons(act('preview','预览','outline'),act('send','寄出回信','primary'))+'<a class="secondary" href="#m/'+a.id+'">返回纸条</a>'+act('discard','删除这张纸条','danger'));
 listen('preview',()=>{const story=clean($('#story').value);if(!story)return toast('先写下故事吧。');draw({...n,story});poster('回信预览')});
 listen('send',async()=>{
  const text=clean($('#story').value);if(!text)return toast('先写下故事吧。');
  const seq=rev;
  const prev=await story(a,n);
  if(!prev)await api(a,'reply',{boat:n.id,text:JSON.stringify(['letter1',text,Date.now()])});
  if(seq===rev)letter(a,{...n,story:prev?.story||text},true)
 });
 listen('discard',async()=>{if(confirm('确定删除这张纸条？')){await api(a,'discard',{boat:n.id});goto('#m/'+a.id)}})
}
function letter(a,n,sent=false){
 const own=a?.role==='m';
 if(a)seen(a,n);
 show('story',tag(!a?'回信示例':own?'寄给 '+esc(n.from):'来自 '+esc(state.owner||'朋友'))+
 '<h1>'+(!a?'买葱的后续':own?(sent?'回信已寄出！':'寄出的故事'):'你等的回信到了！')+'</h1><p>'+
 (own?'朋友在原浏览器打开邀请，或回到枝间收件箱，就能读到这封信。':'一张纸条，后来真的变成了故事。')+'</p>'+
 buttons(act('save','保存回信卡 ↓','primary'))+
 (own?'<a class="secondary" href="#m/'+a.id+'">返回纸条</a>':'<a class="secondary" href="#new">我也想发邀请 ↗</a>')+
 (a?safety(a):''),n);
 listen('save',()=>poster('一件小事回信'));if(a)backup(a)
}
function waiting(a,n){
 show('list',tag('给 '+esc(state.owner||'朋友')+' 的 2027')+'<h1>纸条已寄出！</h1><blockquote>'+esc(n.task)+'</blockquote><p>等 TA 做了这件事，就能寄给你一个故事。用此浏览器打开原邀请或枝间收件箱，即可查看回信。</p>'+
 buttons(act('refresh','看看回信到了吗','primary'))+safety(a)+'<a class="secondary" href="#new">我也想发邀请 ↗</a>');
 listen('refresh',route);backup(a)
}
async function route(){
 const seq=++rev;
 active=null;
 dlg.close();
 let [role,id,extra,token]=location.hash.slice(1).split('/');
 document.querySelectorAll('nav a').forEach(el=>el.classList.toggle('current',el.hash===(!role||role==='new'?'#new':'#mine')));
 if(!role||role==='new')return create();
 if(role==='mine')return mine();
 if(role==='sample'){Object.assign(state,{owner:'',url:''});return letter(null,demo)}
 const restore=role==='restore';
 if(restore){role=id;id=extra;extra=null}
 show('list','<p>正在取信…</p>');
 try{
  if(!valid(id)||!['m','r','i'].includes(role)||restore&&(!/^[a-f0-9]{64}$/.test(token)||role==='i'))throw Error('链接不完整。');
  const publicView=role==='i';
  if(publicView)role=credential('m',id)?'m':'r';
  const key=restore?token:credential(role,id)||(publicView?secret():'');
  if(!key)throw Error('请用原来的浏览器打开，或使用备份的私人链接。');
  const a={id,role,key};
  const result=await api(a,'open');
  if(seq!==rev)return;
  const [tagName,name,art,hint]=JSON.parse(result.q);
  if(tagName!=='thing1'||typeof name!=='string'||name.length>10||![1,2,3].includes(art)||!Number.isInteger(hint)||!prompts[hint]||result.owner!==(role==='m'))throw Error('邀请无效。');
  Object.assign(state,{owner:name,art,hint,url:url+'#i/'+id});
  const notes=result.notes.filter(n=>result.owner||n.mine).map(parseNote).filter(Boolean);
  if(!result.owner&&!notes.length){
   if(!publicView)throw Error('未找到纸条，可能已被移除。');
   return write(a)
  }
  if(restore){
   if(!remember(a,name))toast('当前浏览器无法永久保存入口。');
   history.replaceState(null,'','#'+role+'/'+id)
  }
  active=a;
  if(result.owner){
   if(extra==='share')return share(a);
   if(!extra)return manage(a,notes)
  }
  const n=result.owner?notes.find(x=>x.id===extra):notes[0];
  if(!n)throw Error('这张纸条已被移除。');
  const reply=n.replies?await story(a,n):null;
  if(seq!==rev)return;
  if(reply)return letter(a,{...n,story:reply.story});
  if(result.owner)return compose(a,n);
  waiting(a,n)
 }catch(e){
  if(seq!==rev)return;
  show('list','<h1>没能打开这张票</h1><p>'+esc(e instanceof SyntaxError?'邀请无效。':e.message)+'</p>'+act('refresh','再试一次')+back);
  listen('refresh',route)
 }
}
await Promise.all(images.map(i=>i.decode()));
window.addEventListener('hashchange',route);
window.addEventListener('pageshow',e=>{if(e.persisted&&active&&main.dataset.screen==='list')route()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active&&main.dataset.screen==='list'&&!dlg.open)route()});
route();
