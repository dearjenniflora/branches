import {test} from "node:test";
import assert from "node:assert/strict";
import {store} from "./store.mjs";
import api from "../worker.js";

function setup() {
  const env={
    DB:store([new URL("../migrations/004_impressions.sql",import.meta.url),new URL("../migrations/008_graduation.sql",import.meta.url)]),
    ACCOUNTS:{fetch(req){
      const auth=req.headers.get("Authorization")||"";
      const ok=auth==="Bearer valid"||/^Bearer test-[0-9a-f]{64}$/.test(auth);
      return Response.json(ok?{username:auth==="Bearer valid"?"小禾":auth.slice(7)}:{},{status:ok?200:401});
    }}
  };
  async function call(device,operation,fields={},status=200,session="test-"+device) {
    const headers={"Content-Type":"application/json"};
    if(session)headers.Authorization="Bearer "+session;
    const request=new Request("https://example.org/",{
      method:"POST",headers,body:JSON.stringify({action:"impressions",device,operation,...fields})
    });
    const res=await api.fetch(request,env);
    const data=await res.json();
    assert.equal(res.status,status,JSON.stringify(data));
    return data;
  }
  return {call,env};
}
const a="a".repeat(64), b="b".repeat(64), c="c".repeat(64);
const card={name:"小鱼",first:"初见",now:"只有我们知道的秘密"};

test("mutual cards, privacy, ownership, pausing and uniqueness",async()=>{
  const {call}=setup();
  const {book}=await call(a,"create",{name:"阿禾"});
  const id=book.id;
  assert.equal((await call(a,"create",{name:"另一个人"})).book.id,id);
  await call(a,"send",{id,...card},400);
  await call(b,"send",{id,...card,now:"  "},400);
  await call(b,"send",{id,...card,first:"长".repeat(181)},400);
  assert.equal((await call(b,"books")).books.length,0);
  const other=(await call(b,"send",{id,...card})).book;
  await call(b,"send",{id,...card},409);
  const visit=await call(c,"visit",{id});
  assert.deepEqual(Object.keys(visit.target).sort(),["id","kind","name","open","year"]);
  assert(!JSON.stringify(visit).includes(card.now));
  await call(c,"read",{id},403);
  await call(b,"toggle",{id,open:false},403);
  await call(a,"toggle",{id,open:false});
  await call(c,"send",{id,...card},403);
  const first=await call(a,"read",{id});
  assert.equal(first.cards.length,1);
  assert.equal(first.cards[0].replied,0);
  assert.equal(first.cards[0].sender,other.id);
  await call(b,"toggle",{id:other.id,open:false});
  await call(a,"send",{id:other.id,first:"以前",now:"现在"});
  assert.equal((await call(b,"read",{id:other.id})).cards[0].now,"现在");
  assert.equal((await call(a,"read",{id})).cards[0].replied,1);
  await call(a,"toggle",{id,open:true});
  await call(c,"send",{id,...card});
});

test("verified identity takes precedence over device and cannot be forged",async()=>{
  const {call,env}=setup();
  const {book}=await call(a,"create",{name:"小羽"},200,"valid");
  await call(a,"read",{id:book.id,username:"小禾"},403);
  await call(a,"read",{id:book.id},401,"expired");
  assert.equal((await call(b,"books",{},200,"valid")).books[0].id,book.id);
  env.IMPRESSION_WRITES={limit:()=>({success:false})};
  await call(b,"send",{id:book.id,...card},429);
  await call(a,"read",{id:book.id},200,"valid");
});

test("cursor includes every card once, even when new mail arrives between pages",async()=>{
  const {call}=setup();
  const {book:{id}}=await call(a,"create",{name:"小鱼"});
  for(let i=0;i<103;i++)await call(i.toString(16).padStart(64,"0"),"send",{id,...card,name:String(i)});
  let page=await call(a,"read",{id});
  const cards=page.cards;
  await call(b,"send",{id,...card});
  while(page.before) {
    page=await call(a,"read",{id,before:page.before});
    cards.push(...page.cards);
  }
  assert.deepEqual(cards.map(c=>c.name),Array.from({length:103},(_,i)=>String(102-i)));
});

test("graduation exchanges use the invitation cohort, independently of year-end cards",async()=>{
  const {call}=setup();
  const {book:annual}=await call(a,"create",{name:"阿禾"});
  const year=annual.year;
  const grad={kind:"graduation",name:"小A",year};
  await call(a,"create",{...grad,year:year+100},400);
  const {book:{id}}=await call(a,"create",grad);
  assert.notEqual(id,annual.id);
  assert.equal((await call(a,"create",grad)).book.id,id);
  const other=(await call(a,"create",{...grad,year:year-1})).book;
  assert.notEqual(id,other.id);
  const wish="下次还坐同桌！";
  await call(b,"send",{...card,id,wish:"啊".repeat(181)},400);
  const {book:bGrad}=await call(b,"send",{...card,id,wish,year:year-1,kind:"annual"});
  assert.equal(bGrad.kind,"graduation");
  assert.equal(bGrad.year,year);
  const {book:bAnnual}=await call(b,"send",{...card,id:annual.id,kind:"graduation",wish});
  assert.equal(bAnnual.kind,"annual");
  assert.equal((await call(a,"read",{id:annual.id})).cards[0].wish,"");
  assert.equal((await call(a,"read",{id:other.id})).cards.length,0);
  assert.equal((await call(a,"read",{id})).cards[0].wish,wish);
  assert.equal((await call(a,"books")).books.length,3);
  const visit=await call(c,"visit",{id});
  assert.equal(visit.target.kind,"graduation");
  assert(!JSON.stringify(visit).includes(wish));
  await call(c,"read",{id},403);
  await call(c,"toggle",{id,open:false},403);
  await call(a,"send",{...card,id:bGrad.id});
  assert.equal((await call(a,"read",{id})).cards[0].replied,1);
  assert.equal((await call(a,"read",{id:annual.id})).cards[0].replied,0);
  assert.equal((await call(b,"read",{id:bGrad.id})).cards[0].wish,"");
});

test("impression operations require a signed-in user, even with a browser key",async()=>{
  const {call}=setup();
  for(const operation of ["books","read","create","send","visit","toggle"]){
    await call(a,operation,{...card,legacy:true},401,"");
    await call(a,operation,{...card},401,"expired");
  }
  await call(a,"create",{...card,legacy:true},403);
  const {book}=await call(a,"create",card);
  await call(b,"send",{...card,id:book.id,legacy:true},403);
});
test("legacy ownership stays on the original device after login",async()=>{
  const {call,env}=setup();
  const hash=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("impressions/device/"+a))).toString("hex");
  const id="e".repeat(32),year=new Date(Date.now()+8*3600000).getUTCFullYear();
  await env.DB.prepare("INSERT INTO impression_books(id,owner_hash,year,name) VALUES (?,?,?,?)").bind(id,hash,year,"旧簿").run();
  const {book}=await call(b,"send",{...card,id});
  await call(a,"read",{id},403);
  await call(c,"read",{id,legacy:true},403);
  assert.equal((await call(a,"books",{legacy:true})).books[0].id,id);
  assert.equal((await call(a,"read",{id,legacy:true})).cards.length,1);
  await call(a,"send",{...card,id:book.id,legacy:true});
  assert.equal((await call(b,"read",{id:book.id})).cards[0].replied,1);
  assert.equal((await call(a,"books")).books.length,0);
});
