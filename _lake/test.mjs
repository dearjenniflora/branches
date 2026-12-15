import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import worker from './worker.mjs'
const live=process.argv.includes('--live')
const db=new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
const env={DB:{prepare(q){
  const stmt=db.prepare(q)
  return {bind(...args){return {run:()=>({meta:stmt.run(...args)}),all:()=>({results:stmt.all(...args)}),first:()=>stmt.get(...args)}}}
}},LIMIT:{limit:()=>({success:true})}}
const [owner,a,b,c]=Array.from({length:4},()=>randomBytes(32).toString('hex'))
const url='https://echo-api.dearjenniflora.com/'
const origin='https://branches.dearjenniflora.com'
let id
async function call(key,op,more={},status=200){
  const req=new Request(url,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({id,key,op,...more})})
  const res=live?await fetch(req,{signal:AbortSignal.timeout(15000)}):await worker.fetch(req,env)
  assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin)
  assert.equal(res.status,status,op+' returned '+res.status)
  const data=await res.json()
  assert(!JSON.stringify(data).includes(key))
  return data
}
try{
  id=(await call(owner,'create',{text:'回音湖流程验证'},201)).id
  await call(a,'answer',{text:'私信'},201)
  await call(a,'answer',{text:'重复'},409)
  await call(b,'answer',{text:'同题分享',shared:true},201)
  const lake=await call(owner,'open',{manage:true})
  assert(lake.owner&&lake.notes.length===2)
  const boat=lake.notes[0].id
  await call(owner,'reply',{boat,text:'追问'})
  await call(b,'reply',{boat,text:'回复'})
  assert.equal((await call(b,'thread',{boat})).thread.length,2)
  assert.equal((await call(c,'open')).notes.length,0)
  assert.equal((await call(a,'open')).notes.length,2)
  assert.equal((await call(b,'open')).notes.length,1)
  assert.equal((await call(a,'thread',{boat})).thread.length,0)
  await call(a,'reply',{boat,text:'无权'},403)
  await call(b,'remove',{},403)
  await call(c,'open',{manage:true},403)
  await call(a,'discard',{boat},403)
  await call(b,'discard',{boat})
  assert.equal((await call(owner,'open')).notes.length,1)
}finally{
  if(id){await call(owner,'remove');await call(owner,'open',{},404)}
}
console.log(live?'Production':'Local','lake flow and permissions passed, test data removed')
