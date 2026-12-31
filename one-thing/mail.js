import {postalAccount,saveAccount} from '../christmas/client.js?v=20';
// Only pre-account tickets use browser capabilities.
export async function tickets(mail=false){
 const local=archive();
 if(!postalAccount())return local;
 const {items}=await api({},'tickets',{mail});
 return [...items.filter(a=>valid(a.id)&&['r','m'].includes(a.role)&&typeof a.name==='string'),...local].sort((a,b)=>b.when-a.when)
}
const prefix='branches.thing.';
const memory=new Map();
export const valid=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
export const secret=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
function read(k){try{return localStorage.getItem(prefix+k)||memory.get(k)}catch{return memory.get(k)}}
function put(k,v){memory.set(k,v);try{localStorage.setItem(prefix+k,v);return true}catch{return false}}
export function credential(role,id){return read(role+id)}
export function storeKey(a){return put(a.role+a.id,a.key)}
export function archive(){
 const items=[];
 const keys=new Set(memory.keys());
 try{for(const k of Object.keys(localStorage))if(k.startsWith(prefix))keys.add(k.slice(prefix.length))}catch{}
 for(const k of keys)if(/^entry\.[mr][a-f0-9]{32}$/.test(k)){
  try{const a=JSON.parse(read(k));if(valid(a.id)&&['m','r'].includes(a.role)&&credential(a.role,a.id))items.push(a)}catch{}
 }
 return items.sort((a,b)=>b.when-a.when)
}
export function remember(a,name){
 const ok=storeKey(a);
 return put('entry.'+a.role+a.id,JSON.stringify({id:a.id,role:a.role,name,when:Date.now()}))&&ok
}
export function forget(a){
 for(const k of [a.role+a.id,'entry.'+a.role+a.id]){
  memory.delete(k);try{localStorage.removeItem(prefix+k)}catch{}
 }
}
export async function api(auth,op,args={}){
 const reading=['open','thread','tickets'].includes(op);
 const token=postalAccount()?.token;
 const headers={'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const body=JSON.stringify({op,id:auth.id,key:auth.key||secret(),legacy:!!auth.key,manage:auth.role==='m',...args});
 for(let i=0;i<2;i++){
  let res,data;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),reading?10000:20000);
  try{
   res=await fetch('https://echo-api.dearjenniflora.com/',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
    signal:controller.signal,headers,body});
   data=await res.json();
  }catch{}finally{clearTimeout(timeout)}
  if(!data||res.status>=500){
   if(!i&&reading)continue;
   throw Error(reading?'暂时连不上，请重试。':'连接中断，请刷新确认是否送达。')
  }
  if(token!==postalAccount()?.token)throw Error('账号已切换，请刷新。');
  if(!res.ok){
   if(res.status===401&&token)saveAccount(null);
   const err=Error(res.status===404?'这张票已收回。':res.status===429?'稍后再来查看吧。':data.error||'暂时无法打开。');
   err.status=res.status;throw err
  }
  return data
 }
}
export function parseNote(row){
 try{
  const [tag,task,from]=JSON.parse(row.text);
  if(tag==='ticket1'&&typeof task==='string'&&typeof from==='string'&&task.length<=48&&from.length<=10)
   return {task,from:from||'匿名朋友',id:row.id,replies:row.replies,date:row.created}
 }catch{}
 return null
}
export async function story(auth,n){
 const {thread}=await api(auth,'thread',{boat:n.id});
 for(const m of thread.slice().reverse()){
  if(m.guest)continue;
  try{
   const [tag,text,date]=JSON.parse(m.text);
   if(tag==='letter1'&&typeof text==='string'&&text.length<=90&&Number.isFinite(date))return {story:text,date}
  }catch{}
 }
 return null
}
export async function inbox(item){
 const auth={...item,key:credential(item.role,item.id)};
 const rows=[];
 let result;
 try{result=item.notes?{owner:item.role==='m',notes:item.notes}:await api(auth,'open')}catch(e){if(e.status===404)return {rows};throw e}
 for(const raw of result.notes){
  if(item.notes){raw.mine=!result.owner;raw.replies=Number(!!raw.reply)}
  if(!result.owner&&!raw.mine)continue;
  const n=parseNote(raw);if(!n)continue;
  let date=new Date(n.date.replace(' ','T')+'Z'),text=n.task;
  if(!result.owner){
   if(!n.replies)continue;
   let reply;
   if(item.notes){
    try{
     const [tag,story,date]=JSON.parse(raw.reply);
     if(tag==='letter1'&&typeof story==='string'&&Number.isFinite(date))reply={story,date}
    }catch{}
   }else reply=await story(auth,n);
   if(!reply)continue;
   date=new Date(reply.date);text=reply.story
  }
  const id=item.role+n.id;
  rows.push({type:'thing',key:'thing/'+id,id,title:result.owner?'一件小事 · '+n.from+' 的纸条':'一件小事 · '+(item.name||'朋友')+' 的回信',
   text,seen:!!read('seen.'+id),pending:result.owner&&!n.replies,date,
   href:'./one-thing/#'+item.role+'/'+item.id+(result.owner?'/'+n.id:'')})
 }
 return {rows}
}
export function seen(a,n){put('seen.'+a.role+n.id,'1')}
