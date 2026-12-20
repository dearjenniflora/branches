import {createHash} from "node:crypto";
import {test} from "node:test";
import assert from "node:assert/strict";
import {readdirSync} from "node:fs";
import {store} from "./store.mjs";
import worker from "../_christmas/worker.mjs";
test("Private replies stay with the sender and cannot be redirected or replaced", async () => {
  const root = new URL("../_christmas/migrations/",import.meta.url);
  const DB=store(readdirSync(root).filter(f=>f.endsWith(".sql")).sort().map(f=>new URL(f,root)));
  const origin="http://127.0.0.1:8000", quota={limit:()=>({success:true})};
  const env={DB,SITE_ORIGIN:origin,VISITS:quota,WRITES:quota};
  const post=async(path,key,body,status=200)=>{
    const headers={Origin:origin,"Content-Type":"application/json"};
    if(key)headers.Authorization="Bearer "+key;
    const response=await worker.fetch(new Request(origin+"/christmas-api/"+path,{
      method:body?"POST":"GET",headers,body:JSON.stringify(body)
    }),env);
    assert.equal(response.status,status,path);
    return response.json();
  };
  const id=crypto.randomUUID(),nonce="a".repeat(64),guest="b".repeat(64),other="c".repeat(64);
  const base="trees/"+id+"/", visitorId=crypto.randomUUID();
  const payload={id,visitorId,name:"树",ownerKey:nonce};
  await post("trees",null,payload,401);
  const {token:ownerKey}=await post("account/register",null,{username:"owner@example.org",proof:"e".repeat(64)});
  await post("trees",ownerKey,payload,201);
  await post("trees",ownerKey,payload,200);
  await post("trees",ownerKey,{...payload,id:crypto.randomUUID()},409);
  await post(base+"owner",nonce,undefined,403);
  const note=()=>({requestId:crypto.randomUUID(),visitorId,body:"愿你开心"});
  await post(base+"messages",null,note(),401);
  await post(base+"messages?return=guest",guest,note(),401);
  await post(base+"photo-message",null,{},401);
  // Messages sent before the login requirement keep their original reply destination.
  for (const dest of [null,createHash("sha256").update("reply/guest/"+guest).digest("hex")]) {
    DB.prepare("INSERT INTO messages(request_id,tree_id,visitor_id,body,author,return_hash) VALUES(?,?,?,?,?,?)")
      .bind(crypto.randomUUID(),id,visitorId,"愿你开心","匿名的朋友",dest).run();
  }
  const credentials={username:"user@example.org",proof:"d".repeat(64)};
  const {token}=await post("account/register",null,credentials);
  await post(base+"messages?return=account",token,note(),201);
  const {messages}=await post(base+"owner",ownerKey);
  assert.deepEqual(messages.map(m=>m.can_reply),[1,1,0]);
  assert.doesNotMatch(JSON.stringify(messages),/user@example|return_hash|visitor_id|request_id|recipient/);
  const answer={body:"圣诞快乐",recipient:other};
  const reply=base+"reply?message=";
  await post(reply+1,ownerKey,answer,404);
  await post(reply+2,null,answer,401);
  await post(reply+2,token,answer,403);
  await post(reply+2,ownerKey,{body:" "},400);
  await post(reply+2,ownerKey,answer);
  const again=await post(reply+2,ownerKey,{body:"替换"});
  assert.ok(again.alreadySent);
  assert.equal(again.reply.body,answer.body);
  const box="replies?return=guest";
  assert.equal((await post(box,other)).letters.length,0);
  assert.equal((await post(box,ownerKey)).letters.length,0);
  const [received]=(await post(box,guest)).letters;
  assert.equal(received.body,answer.body);
  await post(box,other,{id:received.id});
  assert.equal((await post(box+"&summary=1",guest)).unread,1);
  await post(box,guest,{id:received.id});
  assert.equal((await post(box+"&summary=1",guest)).unread,0);
  await post(reply+3,ownerKey,answer);
  const login=await post("account/login",null,credentials);
  assert.equal((await post("replies?return=account",login.token)).letters[0].body,answer.body);
  assert.equal((await post(box,login.token)).letters.length,0);
  await post("replies?return=account",other,undefined,401);
  assert.equal((await post(box,guest)).letters.length,1);
  assert.doesNotMatch(JSON.stringify(await post("trees/"+id)),/圣诞快乐|return_hash|recipient/);
});
