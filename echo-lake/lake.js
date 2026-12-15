(()=>{
const root=document.getElementById('echo-lake'), view=root.querySelector('#lake-content'), stamp=root.querySelector('#postmark').innerHTML
const note=(text,shared=false,mine=false)=>({text,shared,mine,thread:[]})
const topic=(tag,q,...a)=>({tag,q,notes:a.map((t,i)=>note(t,i!==1))})
function sample(){
 return {version:2,guest:false,index:0,selected:0,topics:[
  topic('朋友眼中的我','在你眼里，哪一刻的我最像我自己？',
  '那次我们赶末班车，你跑到一半突然停下来，指着天说，快看，月亮好像一瓣蒜。到现在我每次都想起你。',
  '其实是你第一次跟我说「今天不想听你讲他了」。我松了口气，原来你在我面前也能不那么懂事。',
  '我好像只见过你在人群里的样子。说实话，我一直很好奇，聚会散了以后，你一个人回家的路上在想什么？'),
  topic('聊聊女性主义','你第一次因为「女孩子就该这样」感到生气，是什么时候？',
  '过年吃完饭，我跟堂哥都在看电视，奶奶只叫我去洗碗。那天我第一次把抹布塞到了他手里。',
  '想不起来第一次了。倒是记得妈妈去学游泳，家里人问她谁来做晚饭。那时候我也问了。现在想起这事，挺难受的。',
  '我喜欢做饭，也喜欢照顾人。让我生气的是，轮到我想被照顾的时候，大家好像都不知道该怎么办。'),
  topic('关于亲密','我们之间，有什么话是你练习过很多次，却一直没说出口的？',
  '你搬走那天我其实想说，能不能再陪我走一趟去超市的路？我后来一个人走了好久。',
  '有时候你太快帮我想出解决办法了。我知道你在意我，可我还没讲到最难受的地方呢。',
  '我还留着我们吵架那天你买给我的那张车票。字都快看不清了。')
 ]}
}
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const pad=n=>String(n).padStart(2,'0')
function boat(i,count,empty=false,offset=0){
 const [x,y]=count===4?[[14,38],[37,65],[61,36],[85,60]][i]:count===3?[[19,51],[51,31],[81,57]][i]:count===2?[[29,50],[70,37]][i]:[50,44]
 const [paper,side,fold,ink]=[['#fff9df','#e4be87','#c79365','#8e492b'],['#fff0e9','#e9a892','#bb7169','#783e3e'],['#f2fbf6','#a0c6bf','#568783','#285955'],['#f7f2ff','#bdb7d6','#867baa','#514373']][i]
 const tag=empty?'span':'button'
 return '<'+tag+' class="boat" style="left:'+x+'%;top:'+y+'%;position:absolute;transform:translate(-50%,-50%);width:clamp(72px,'+(count===4?16:19)+'%,142px)" '+(empty?'aria-hidden="true"':'data-act="read'+(i+offset)+'" aria-pressed="'+(state.selected===i+offset)+'" aria-label="读第'+(i+offset+1)+'封回信"')+'>'+
 '<svg viewBox="0 0 140 105" aria-hidden="true"><g class="waves" fill="none" stroke="#fffce3"><ellipse cx="70" cy="78" rx="65" ry="10" stroke-width="1.5"/><ellipse cx="70" cy="78" rx="78" ry="17" stroke-width="1.2" stroke-dasharray="60 22 44 42 49 32"/></g>'+
 '<path fill="'+side+'" opacity=".45" d="M23 81L118 81 103 88 74 86 91 90 55 90 39 86 53 85Z"/>'+
 '<g class="fold"><path d="M6 46L74 36 134 46 69 64Z" fill="'+fold+'"/><path d="M34 55L77 9 106 56Z" fill="'+paper+'"/><path d="M77 9L69 66 109 56Z" fill="'+side+'"/><path d="M6 46L71 62 113 77 32 77Z" fill="'+side+'"/><path d="M6 46L75 63 44 68Z" fill="'+fold+'" opacity=".65"/><path d="M31 77L134 46 109 77Z" fill="'+paper+'"/><path d="M31 77L134 46" stroke="#fffcf3" stroke-width="1.6"/><path d="M34 76L107 76 111 72Z" fill="'+side+'" opacity=".6"/>'+
 (empty?'':'<text x="93" y="71" font-size="14" font-style="italic" font-weight="600" text-anchor="middle" fill="'+ink+'" font-family="Georgia,serif">'+pad(i+offset+1)+'</text>')+
 '</g><g class="glint" fill="#fffce3"><path d="M109 7Q110 22 120 23Q110 25 109 38Q108 25 98 23Q108 22 109 7M29 19Q29 27 36 28Q30 29 29 37Q28 29 22 28Q28 27 29 19"/><circle cx="123" cy="13" r="2.7"/></g></svg></'+tag+'>'
}
const paths={prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',new:'M12 4v16M4 12h16',reply:'M9 5l-6 6 6 6M4 11h9q8 0 8 9',letter:'M2 5h20v14H2zM2 6l10 7 10-7'}
const icon=k=>'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
const btn=(act,label,cls='',aria='')=>'<button type="button" data-act="'+act+'" class="'+cls+'"'+(aria?' aria-label="'+aria+'"':'')+'>'+label+'</button>'
const panel=document.querySelector('#panel'), contents=document.querySelector('#contents'), tools=document.querySelector('#tools'), notice=document.querySelector('#notice')
try{document.documentElement.style.colorScheme=localStorage.getItem('branches.theme')==='dark'?'dark':'light'}catch{}
const examples=sample().topics
const state={selected:0}
let t, auth, demo=0, mode='', busy=false, generation=0, timer
const base=location.origin+location.pathname
const prefix='branches.lake.'
const memory=new Map()
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')
function get(k){try{return localStorage.getItem(prefix+k)||memory.get(k)}catch{return memory.get(k)}}
function put(k,v){
 memory.set(k,v)
 try{localStorage.setItem(prefix+k,v);return true}catch{return false}
}
function archive(){
 try{return JSON.parse(get('list')||'[]')}catch{return []}
}
function remember(){
 const rows=archive().filter(x=>x.id!==auth.id||x.manage!==auth.manage)
 rows.unshift({id:auth.id,q:t.q,manage:auth.manage})
 put('list',JSON.stringify(rows))
}
function toast(msg){
 notice.hidden=false;notice.textContent=msg;clearTimeout(timer)
 timer=setTimeout(()=>notice.hidden=true,3600)
}
function dialog(html){contents.innerHTML=html;panel.showModal()}
async function api(op,args={},credentials=auth){
 const reading=op==='open'||op==='thread'
 const body=JSON.stringify({...credentials,op,...args})
 for(let attempt=0; ;attempt++){
  let res
  try{
   res=await fetch('https://echo-api.dearjenniflora.com/',{
    method:'POST',headers:{'Content-Type':'application/json'},body,
    signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(reading?9000:30000):undefined
   })
  }catch{
   if(!reading)throw Error('网络中断，送达状态未知。请先刷新确认。')
   if(attempt===2)throw Error('暂时连不上湖面，请稍后重试。')
  }
  if(reading&&attempt<2&&(!res||res.status>=500)){
   await new Promise(resolve=>setTimeout(resolve,450*(attempt+1)))
   continue
  }
  const data=await res.json().catch(()=>{throw new Error('网络暂时不稳定，请刷新查看。')})
  if(!res.ok)throw new Error(data.error||'暂时连不上湖面。')
  return data
 }
}
const selected=()=>t.notes[state.selected]
const mine=n=>t.owner||n.mine
function compose(kind){
 const create=kind==='new',answer=kind==='answer'
 const title=create?'想问朋友们什么？':answer?'写一封匿名回信':t.owner?'私下追问':'回复主人'
 const hint=create?'在你眼里，哪一刻的我最像我自己？':answer?'先写下你的答案，再读其他人愿意分享的回信。':'想接着说点什么？'
 const action=create?'生成邀请链接':answer?'折成纸船，匿名送出':'发送'
 return '<form data-kind="'+kind+'"><h3>'+title+'</h3><textarea required aria-label="'+title+'" maxlength="'+(create?100:800)+'" rows="3" placeholder="'+hint+'"></textarea>'+
 (answer?'<label><input type="checkbox">也让答过这道题的人读到这封信</label>':'')+
 '<small>'+(create?'拿到邀请链接的人都能读到问题。请妥善保管稍后生成的管理链接。':answer?'默认仅你和主人可见。请用同一浏览器重访链接，查看主人的追问。':'仅双方可见')+'</small>'+
 '<div class="flex apart">'+(answer?'<small>请避免透露身份信息</small>':btn('cancel','取消'))+'<button class="solid">'+action+'</button></div><div role="alert" class="error"></div></form>'
}
function read(){
 const n=selected(),i=state.selected,total=t.notes.length
 const foot=total>1?'<div class="steps">'+btn('back',icon('prev'),'','上一封')+pad(i+1)+' / '+pad(total)+btn('forward',icon('next'),'','下一封')+'</div>':''
 const threads=(n.thread||[]).map(m=>'<div class="thread"><b>'+(m.guest?(t.owner?'匿名朋友':'我'):(t.owner?'我':'主人'))+' · 仅双方可见</b>'+safe(m.text)+'</div>').join('')
 const privacy=auth?(n.shared?'同题可见':'仅双方可见'):'示例'
 const action=!auth?btn('use','用这道题邀请朋友','link'):mine(n)?btn('reply',icon('reply')+(n.replies?'继续聊':t.owner?'私下追问':'回复主人'),'link'):'<small>对方同意分享</small>'
 return '<div class="flex byline"><strong>'+(n.mine?'我的回信':'匿名回信')+' <span class="num">'+pad(i+1)+'</span></strong><small>'+privacy+'</small></div>'+stamp+
 '<p class="letter">'+safe(n.text)+'</p>'+threads+(mode==='reply'?compose('reply'):'<div class="flex apart foot">'+action+foot+'</div>')
}
function render(){
 const notes=t.notes,offset=Math.floor(state.selected/4)*4, group=notes.slice(offset,offset+4)
 const boats=group.map((n,i)=>boat(i,group.length,false,offset)).join('')||boat(0,1,true)
 const title=t.q===examples[0].q?'在你眼里，哪一刻的我<br>最像我自己？':safe(t.q)
 const caption=auth?(t.owner?'我的问题':'朋友想问你'):btn('prev',icon('prev'),'','上一题')+'示例 · '+t.tag+btn('next',icon('next'),'','下一题')
 const stage='<section class="water '+(!notes.length?'blank ':'')+(t.q.length>32?'long':'')+'"><div class="paging">'+caption+'</div><h2>'+title+'</h2><div class="fleet">'+boats+'</div></section>'
 tools.innerHTML=btn('list','我的湖')+btn('new',icon('new')+'写新问题','solid')
 const count=!auth?'示例回信':t.owner?'收到回信':'可读回信'
 const bar='<div class="toolbar flex apart"><div class="count">'+icon('letter')+count+' <em>'+notes.length+'</em> 封</div>'+
 (!auth?'<small>点纸船读信</small>':t.owner?btn('invite','复制邀请链接','solid'):btn('own','我的回信'))+'</div>'
 const answer=auth&&!t.owner&&!notes.length
 const page=notes.length?read():answer?compose('answer'):'<div class="empty">等第一只纸船漂来。<small>把邀请链接发给朋友，就能收到匿名回信。</small></div>'
 const controls=auth?'<div class="flex row-actions">'+btn('refresh','刷新回信')+(t.owner?btn('backup','保存管理链接'):'')+(selected()&&mine(selected())?btn('discard',t.owner?'删除这封信':'撤回这封信'):'')+(t.owner?btn('remove','删除问题'):'')+'</div>':''
 view.innerHTML=stage+'<div class="deck">'+(answer?'':bar)+'<section class="page" aria-live="polite">'+page+'</section>'+controls+'</div>'
}
async function select(i){
 const gen=++generation
 state.selected=i;mode=''
 const n=selected()
 render()
 if(n?.replies&&mine(n)){
  const result=await api('thread',{boat:n.id})
  if(gen!==generation)return
  n.thread=result.thread
  if(!mode)render()
 }
}
async function load(prefer){
 const gen=++generation
 const lake=await api('open')
 if(gen!==generation)return
 t=lake
 if(t.owner||t.notes.some(n=>n.mine))remember()
 const i=t.notes.findIndex(n=>prefer?n.id===prefer:n.mine)
 await select(Math.max(0,i))
}
function go(hash){
 if(!hash){ history.pushState(null,'',base);route();return }
 if(location.hash==='#'+hash)route()
 else location.hash=hash
}
async function route(){
 ++generation
 panel.close();auth=null;mode='';t=null
 tools.innerHTML=btn('list','我的湖')+btn('new','写新问题','solid')
 const routeHash=location.hash
 view.innerHTML='<div class="empty">正在靠岸…</div>'
 const [kind,id,secret]=location.hash.slice(1).split('/')
 if(!kind){t=examples[demo];await select(0);return}
 try{
  if(!['m','q','restore'].includes(kind)||!/^[a-f0-9]{32}$/.test(id))throw Error('链接不完整。')
  const manage=kind!=='q',slot=(manage?'m':'q')+id
  let key=get(slot)
  if(kind==='restore'){
    history.replaceState(null,'','#m/'+id)
    if(!/^[a-f0-9]{64}$/.test(secret))throw Error('管理链接不完整。')
    key=secret
  }
  if(!key&&manage)throw Error('换了浏览器？请使用之前保存的管理链接。')
  if(!key){key=random();put(slot,key)}
  auth={id,key,manage}
  const credentials=auth
  await load()
  if(auth===credentials&&manage&&t?.owner)put(slot,key)
 }catch(e){
  if(location.hash!==routeHash&&!(kind==='restore'&&location.hash==='#m/'+id))return
  view.innerHTML='<div class="empty">'+safe(e.message)+'<div class="flex">'+btn('refresh','重试')+btn('home','回到湖边','solid')+'</div></div>'
 }
}
function showList(){
 const rows=archive()
 dialog('<h3>我的湖</h3><small>此浏览器里发起和答过的问题</small>'+
 (rows.map((r,i)=>btn('entry'+i,'<small>'+(r.manage?'我问':'我答')+'</small>　'+safe(r.q),'entry')).join('')||'<p>还没有记录，先写一个问题吧。</p>')+btn('home','看看示例'))
}
function backup(){
 dialog('<h3>保存私人管理链接</h3><p class="help">管理权限保存在当前浏览器。换设备前，请私下保存此链接。任何拿到它的人都能读到全部回信和追问、删除问题。</p>'+btn('secret','复制私人管理链接','solid'))
}
async function copy(secret){
 const url=base+(secret?'#restore/'+auth.id+'/'+auth.key:'#q/'+auth.id)
 try{
  await navigator.clipboard.writeText(url)
  panel.close();toast(secret?'管理链接已复制，请勿转发。':'邀请链接已复制，可以发给朋友了。')
 }catch{
  dialog('<h3>'+(secret?'管理链接，请勿转发':'邀请链接')+'</h3><input type="text" readonly aria-label="复制链接"><small>长按或全选复制</small>')
  const input=contents.querySelector('input');input.value=url;input.select()
 }
}
function composeQuestion(use){
 dialog(compose('new'))
 const field=contents.querySelector('textarea')
 if(use)field.value=t.q
 field.focus()
}
root.addEventListener('click',async e=>{
 const a=e.target.closest('[data-act]')?.dataset.act
 if(!a||busy)return
 try{
  if(a==='new'||a==='use')return composeQuestion(a==='use')
  if(a==='close'||a==='cancel'){if(panel.open)panel.close();else{mode='';render()}return}
  if(a==='list')return showList()
  if(a==='home'){panel.close();go('');return}
  if(a.startsWith('entry')){
   const r=archive()[Number(a.slice(5))]
   if(r)go((r.manage?'m/':'q/')+r.id)
   return
  }
  if(a==='refresh'&&!t)return route()
  if(!t)return
  if(a==='invite'||a==='secret')return copy(a==='secret')
  if(a==='backup')return backup()
  if(a==='next'||a==='prev'){
   demo=(demo+(a==='next'?1:-1)+examples.length)%examples.length
   t=examples[demo];await select(0);return
  }
  if(a==='reply'){
   mode='reply';render();view.querySelector('textarea').focus();return
  }
  if(a==='refresh'){if(view.querySelector('textarea')?.value&&!confirm('刷新会丢弃当前草稿，继续吗？'))return;await load();toast('已刷新');return}
  if(a==='discard'||a==='remove'){
   const all=a==='remove'
   if(!confirm(all?'永久删除这道问题、全部回信和追问？':'永久删除这一封回信和相关的私下对话？'))return
   busy=true
   const before=auth, ownBoat=selected()?.mine
   await api(a,{boat:selected()?.id})
   if(auth!==before)return
   put('list',JSON.stringify(archive().filter(r=>r.id!==auth.id||(!all&&(r.manage||(!ownBoat&&auth.manage))))))
   if(all)go('')
   else await load()
   toast('已删除');return
  }
  if(mode&&!confirm('放弃正在写的回复吗？'))return
  if(a==='own')await select(t.notes.findIndex(n=>n.mine))
  if(a.startsWith('read'))await select(Number(a.slice(4)))
  if(a==='forward'||a==='back')await select((state.selected+(a==='back'?-1:1)+t.notes.length)%t.notes.length)
 }catch(err){toast(err.message)}finally{busy=false}
})
root.addEventListener('submit',async e=>{
 e.preventDefault()
 if(busy)return
 const form=e.target,kind=form.dataset.kind,text=form.querySelector('textarea').value.trim()
 const err=form.querySelector('.error'),submit=form.querySelector('button:not([type])')
 if(!text){err.textContent='先写点什么吧。';return}
 const before=auth
 busy=true;submit.disabled=true;err.textContent='正在送出…'
 try{
  if(kind==='new'){
   const key=random()
   const {id}=await api('create',{text},{key})
   const stored=put('m'+id,key)
   panel.close()
   history.pushState(null,'','#m/'+id)
   ++generation
   auth={id,key,manage:true}
   t={q:text,owner:true,notes:[]}
   remember()
   await select(0)
   if(!stored&&t?.owner)backup()
   else toast('问题已放到湖上，请复制邀请链接。')
  }else{
   const boat=kind==='reply'?selected().id:undefined
   await api(kind,{text,boat,shared:!!form.querySelector('input')?.checked})
   if(auth!==before)return
   try{await load(boat)}catch{
    form.querySelector('textarea').value=''
    err.textContent='已送达，暂时无法读取，请刷新页面。'
    return
   }
   toast(kind==='answer'?'纸船已送达，记得回来看看。':'回复已送达。')
  }
 }catch(e){err.textContent=e.message||'未能送达，请稍后重试。'}
 finally{busy=false;submit.disabled=false}
})
panel.addEventListener('close',()=>{contents.replaceChildren()})
panel.addEventListener('cancel',e=>{if(busy)e.preventDefault()})
window.addEventListener('hashchange',route)
route()
})()
