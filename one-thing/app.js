import {postalAccount} from '../christmas/client.js?v=20';
import {tickets,api,valid,credential,remember,forget,parseNote,story,seen} from './mail.js?v=2';
import {demo,draw,images,prompts,state} from './card.js?v=2';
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
dlg.onclose=()=>{if(!dlg.open)$('#content').replaceChildren()};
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
 if(!a.key)return '<small>已存入枝间账号，换手机后登录同一账号即可查看。</small>';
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
async function login(intent,done){
 const seq=rev;
 const {openAccount}=await import('../christmas/account.js?v=14');
 if(seq!==rev||dlg.open)return;
 dialog('登录后'+intent,'<div id="auth"></div>');
 const host=$('#auth'),cancel=$('#close');
 const ok=()=>{if(seq===rev&&dlg.open&&host.isConnected){dlg.close();done()}};
 await openAccount(host,null,null,ok,{intent,cancel,entry:false});
 if(!host.isConnected)return;
 const desc=host.querySelector('#postal-member')?.previousElementSibling;
 if(desc?.tagName==='P')desc.textContent='与圣诞邮局共用枝间账号。换手机登录也能找到纸条和回信。';
 const submit=host.querySelector('[type=submit]');
 if(submit)submit.textContent='登录 / 自动注册';
 const email=host.querySelector('#postal-user');
 if(email){email.type='email';email.focus({preventScroll:true})}
}
function gate(intent){
 show('gate',tag('一件小事　/　2027')+'<h1>'+esc(state.owner||'朋友')+'的邀请</h1><p>登录后'+intent+'，就能在枝间收件箱等到后续。署名留空，对方看不到你的身份。</p>'+buttons(act('login','注册 / 登录','primary')));
 listen('login',()=>login(intent,route));
 return login(intent,route).catch(()=>toast('暂时无法加载登录表单，请重试。'))
}
async function startInvitation(){
 const seq=rev;
 show('sign-in',tag('人生支线票　/　2027')+'<h1>登录后创建<mark>邀请票</mark></h1><div id="auth">正在打开登录页…</div>'+act('sample','看一封回信 ↗'));
 const host=$('#auth'),sample=$('#sample');
 sample.onclick=()=>goto('#sample');
 try{
  const {signInFirst}=await import('../assets/invite-login.js?v=1');
  await signInFirst(host,sample,'创建邀请票','使用枝间账号，换设备也能找到朋友写的小事和你的回信。',()=>{if(seq===rev)route()});
 }catch{
  if(seq!==rev)return;
  host.innerHTML='<p>暂时无法打开登录页。</p>'+act('retry','重新加载','primary');
  $('#retry').onclick=route;
 }
}
function create(){
 Object.assign(state,{owner:'',hint:Math.floor(Math.random()*prompts.length),art:1,url:''});
 if(!postalAccount())return startInvitation();
 show('invite',`<div class="intro">${tag('人生支线票　 /　2027')}<h1>请朋友给你的 2027<br><mark>安排一件小事吧！</mark></h1></div>
 <p>朋友扫码写下小事。等你做了，给 TA 寄一封回信，讲讲那天的故事。</p>
 <label for="owner">我的署名</label><input id="owner" maxlength="10" placeholder="朋友怎么称呼你？">
 ${buttons(act('create','生成我的邀请票 →','primary'))}
 <a class="secondary" href="#sample">看一封回信 ↗</a>`);
 $('#owner').oninput=e=>{state.owner=clean(e.target.value);draw()};
 async function issue(){
  const seq=rev;
  if(!postalAccount())return login('生成邀请票',()=>$('#create')?.click());
  try{
   const {id}=await api({role:'m'},'create',{text:JSON.stringify(['thing1',state.owner,1,state.hint])});
   if(seq===rev)goto('#m/'+id+'/share')
  }catch(e){
   if(seq===rev&&e.status===401)return login('生成邀请票',()=>$('#create')?.click());
   throw e
  }
 }
 listen('create',issue)
}
function share(a){
 show('share',tag('公开邀请票')+'<h1>把这张票发给朋友</h1><p>朋友扫码登录后就能写纸条。收到的小事和寄出的回信，仅你和对应的朋友可见。</p>'+
 buttons(act('save','保存邀请图','primary'),act('copy','复制邀请链接','outline'))+
 '<a class="secondary" href="#m/'+a.id+'">查看收到的纸条 →</a>'+safety(a));
 listen('save',()=>poster('2027一件小事'));listen('copy',()=>copy(state.url));backup(a)
}
async function mine(){
 const seq=rev;
 show('list','<p>正在取信…</p>');
 const entries=await tickets();
 if(seq!==rev)return;
 show('list',tag('收下的纸条　 /　等候的回信')+'<h1>我的 2027</h1>'+
 (entries.length?entries.map(a=>`<a class="note" href="#${a.role}/${a.id}"><span>${a.role==='m'?'收纸条':'读回信'} ↗</span><small>${a.role==='m'?'我发起的':'我参与的'} · ${new Date(a.when).toLocaleDateString()}</small><b>${esc(a.name||(a.role==='m'?'我':'朋友'))} 的 2027</b></a>`).join(''):'<p>这里会保存你发起的邀请和等待的回信。</p>')+
 (postalAccount()?'':act('login','登录查看我的邀请和回信'))+'<a href="#new" class="secondary">发一张新邀请 ＋</a><a href="#sample" class="secondary">看回信示例 ↗</a>',demo);
 listen('login',()=>login('查看我的 2027',route))
}
function write(a){
 show('write',tag('给 '+esc(state.owner||'朋友')+' 的 2027')+'<h1>给我安排一件小事吧！</h1><p>留一件你想让我做的小事。等我做了，就把那天的故事寄给你。</p>'+idea(true)+
 '<label for="task">你想安排的小事</label><textarea maxlength="48" id="task" placeholder="脑洞不限，48 字以内"></textarea><label for="from">你的名字</label><input id="from" maxlength="10" placeholder="留空就匿名"><small>仅对方可见。匿名也能在枝间收件箱收到回信。</small>'+
 buttons(act('leave','寄出纸条，等 TA 回信','primary'))+'<a class="secondary" href="#new">我也想发邀请</a>');
 bindIdea(true);
 listen('leave',async()=>{
  const seq=rev,task=clean($('#task').value),from=clean($('#from').value);
  if(!task)return toast('先写一件小事吧。');
  delete a.key;
  try{await api(a,'answer',{text:JSON.stringify(['ticket1',task,from]),shared:false})}catch(e){if(e.status===401)return login('写纸条',()=>toast('已重新登录，请确认纸条后寄出。'));if(e.status!==409)throw e}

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
  try{
  const prev=await story(a,n);
  if(!prev)await api(a,'reply',{boat:n.id,text:JSON.stringify(['letter1',text,Date.now()])});
  if(seq===rev)letter(a,{...n,story:prev?.story||text},true)
  }catch(e){if(e.status===401)return login('写回信',()=>toast('已重新登录，请确认故事后寄出。'));throw e}
 });
 listen('discard',async()=>{if(confirm('确定删除这张纸条？')){await api(a,'discard',{boat:n.id});goto('#m/'+a.id)}})
}
function letter(a,n,sent=false){
 const own=a?.role==='m';
 if(a)seen(a,n);
 show('story',tag(!a?'回信示例':own?'寄给 '+esc(n.from):'来自 '+esc(state.owner||'朋友'))+
 '<h1>'+(!a?'旧货市场的后续':own?(sent?'回信已寄出！':'寄出的故事'):'你等的回信到了！')+'</h1><p>'+
 (own?'朋友打开原邀请或枝间收件箱，就能读到这封信。':'一张纸条，后来真的变成了故事。')+'</p>'+
 buttons(act('save','保存回信卡 ↓','primary'))+
 (own?'<a class="secondary" href="#m/'+a.id+'">返回纸条</a>':'<a class="secondary" href="#new">我也想发邀请 ↗</a>')+
 (a?safety(a):''),n);
 listen('save',()=>poster('一件小事回信'));if(a)backup(a)
}
function waiting(a,n){
 show('list',tag('给 '+esc(state.owner||'朋友')+' 的 2027')+'<h1>纸条已寄出！</h1><blockquote>'+esc(n.task)+'</blockquote><p>等 TA 做了这件事，就能寄给你一个故事。登录枝间，在收件箱里就能读到回信。</p>'+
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
 if(!postalAccount()&&role!=='sample'&&role!=='restore'){
  if(role==='mine')return gate('查看我的 2027');
  if(role==='i')return gate('写纸条');
 }
 if(role==='mine')return mine().catch(e=>{if(seq===rev){if(e.status===401)return gate('查看我的 2027');show('list','<p>'+esc(e.message)+'</p>'+act('refresh','再试一次'));listen('refresh',route)}});
 if(role==='sample'){Object.assign(state,{owner:'',url:''});return letter(null,demo)}
 const restore=role==='restore';
 if(restore){role=id;id=extra;extra=null}
 show('list','<p>正在取信…</p>');
 try{
  if(!valid(id)||!['m','r','i'].includes(role)||restore&&(!/^[a-f0-9]{64}$/.test(token)||role==='i'))throw Error('链接不完整。');
  const publicView=role==='i';
  if(publicView)role=credential('m',id)?'m':'r';
  const key=restore?token:credential(role,id);
  if(!key&&!publicView&&!postalAccount())return gate('查看纸条和回信');
  const a={id,role,key};
  const result=await api(a,'open');
  if(seq!==rev)return;
  if(publicView&&result.owner)a.role=role='m';
  const [tagName,name,art,hint]=JSON.parse(result.q);
  if(tagName!=='thing1'||typeof name!=='string'||name.length>10||![1,2,3].includes(art)||!Number.isInteger(hint)||hint<0||hint>26||result.owner!==(role==='m'))throw Error('邀请无效。');
  Object.assign(state,{owner:name,art:1,hint:hint%prompts.length,url:url+'#i/'+id});
  const notes=result.notes.filter(n=>result.owner||n.mine).map(parseNote).filter(Boolean);
  if(!result.owner&&!notes.length){
   if(!publicView)throw Error('未找到纸条，请确认登录的账号。');
   if(!result.member)return gate('写纸条');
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
  if(result.owner&&!result.member)return gate('写回信');
  if(result.owner)return compose(a,n);
  waiting(a,n)
 }catch(e){
  if(seq!==rev)return;
  if(e.status===401)return gate('继续');
  show('list','<h1>没能打开这张票</h1><p>'+esc(e instanceof SyntaxError?'邀请无效。':e.message)+'</p>'+act('refresh','再试一次')+back);
  listen('refresh',route)
 }
}
await Promise.all(images.map(i=>i.decode()));
window.addEventListener('hashchange',route);
window.addEventListener('storage',e=>{if(e.key==='branches.christmas.account'||e.key===null)route()});
window.addEventListener('pageshow',e=>{if(e.persisted)route()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active&&main.dataset.screen==='list'&&!dlg.open)route()});
route();
