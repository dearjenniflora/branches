import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomBytes,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import worker from './worker.mjs'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
const login=new Map()
const key=()=>randomBytes(32).toString('hex')
function session(user){const token='Bearer '+key();login.set(token,user);return token}
const owner=session('owner'), reader=session('reader'), third=session('third')
const env={DB:{prepare(q){
 const stmt=db.prepare(q)
 return {bind(...args){return {run:()=>({meta:stmt.run(...args)}),all:()=>({results:stmt.all(...args)}),first:()=>stmt.get(...args)}}}
}},LIMIT:{limit:()=>({success:true})},ACCOUNTS:{fetch(req){
 const username=login.get(req.headers.get('Authorization'))
 return Response.json({username},{status:username?200:401})
}}}
let id
const q=JSON.stringify(['thing1','name',1,26])
async function call(token,op,args={},status=200){
 const headers={Origin:'https://branches.dearjenniflora.com','Content-Type':'application/json'}
 if(token)headers.Authorization=token
 const res=await worker.fetch(new Request('https://echo-api.dearjenniflora.com/',{method:'POST',headers,body:JSON.stringify({op,key:key(),id,...args})}),env)
 assert.equal(res.status,status,op)
 return res.json()
}
await call(null,'create',{text:q},401)
id=(await call(owner,'create',{text:q},201)).id
await call(null,'answer',{text:'note'},401)
await call('Bearer '+key(),'answer',{text:'note'},401)
await call(reader,'answer',{text:'note',shared:true},201)
await call(session('reader'),'answer',{text:'again'},409)
const boat=(await call(session('owner'),'open')).notes[0].id
await call(null,'reply',{boat,text:'no'},401)
await call(third,'reply',{boat,text:'no'},403)
await call(owner,'reply',{boat,text:'story'})
assert.equal((await call(session('reader'),'tickets',{mail:true})).items[0].notes[0].reply,'story')
assert.equal((await call(third,'tickets',{mail:true})).items.length,0)
assert.equal((await call(third,'open')).notes.length,0)
assert.equal((await call(null,'open')).notes.length,0)
await call(owner,'remove')
const old=key()
id='1'.repeat(32)
db.prepare('INSERT INTO lakes (id,question,owner_hash) VALUES (?,?,?)').run(id,q,createHash('sha256').update(id+old).digest('hex'))
assert.ok((await call(null,'open',{key:old})).owner)
await call(null,'answer',{text:'old invite'},401)
await call(reader,'answer',{text:'old invite'},201)
assert.equal((await call(owner,'open',{key:old})).notes.length,1)
console.log('Account gates, legacy invites, per-account replies and isolation passed')
