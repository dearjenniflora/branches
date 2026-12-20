import {test} from "node:test";
import assert from "node:assert/strict";
import {runtime} from "./local.mjs";
import worker from "../worker.mjs";
test("Anonymous numbers and poster consent stay private. Mail notifies once and honors unsubscribe",async t=>{
  const env=runtime();
  const out=[];
  env.POSTAL_MAIL=JSON.stringify({key:"3".repeat(64),api:"re_testing_only"});
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    assert.equal(url,"https://api.resend.com/emails");
    out.push(JSON.parse(options.body));
    return new Response("{}",{status:200});
  });
  const request=async(path,key,body,status=200)=>{
    const res=await worker.fetch(new Request(env.SITE_ORIGIN+"/christmas-api/"+path,{
      method:body?"POST":"GET",headers:{Origin:env.SITE_ORIGIN,Authorization:"Bearer "+(key||""),"Content-Type":"application/json"},
      body:JSON.stringify(body)}),env);
    assert.equal(res.status,status,path);
    return res.json();
  };
  const creds=name=>({username:name+"@example.org",proof:"a".repeat(64)});
  const {token:owner}=await request("account/register",null,creds("owner"));
  const {token:sender}=await request("account/register",null,creds("sender"));
  const id=crypto.randomUUID(),visitorId=crypto.randomUUID(),root="trees/"+id+"/";
  await request("trees",owner,{id,visitorId,name:"冬天",ownerKey:"1".repeat(64)},201);
  for(const [author,posterOk] of [["",true],["星星",false],["",false]]) {
    await request(root+"messages",sender,{visitorId,requestId:crypto.randomUUID(),body:"private letter",author,posterOk},201);
  }
  assert.equal(out.length,0);
  const all=(await request(root+"owner",owner)).messages;
  assert.deepEqual(all.map(m=>[m.author,m.poster_ok]),[["匿名2",0],["星星",0],["匿名1",1]]);
  assert.deepEqual(all.map(m=>m.can_make_poster),[0,0,1]);
  assert.equal((await request(root+"owner?before=2",owner)).messages[0].author,"匿名1");
  assert.equal(env.DB.prepare("SELECT sum(share_ok) AS total FROM messages").first().total,0);
  assert.doesNotMatch(JSON.stringify(env.DB.prepare("SELECT * FROM postal_alerts").all()),/@example/);
  const reply=i=>request(root+"reply?message="+i,owner,{body:"secret reply",email:"intruder@example.org"});
  await reply(1);
  await reply(1);
  assert.equal(out.length,1);
  assert.deepEqual(out[0].to,["sender@example.org"]);
  assert.doesNotMatch(out[0].text,/private letter|secret reply|冬天|owner=/);
  const code=out[0].text.split("#")[1];
  await request("alerts",null,{code});
  await request("account/login",null,creds("sender"));
  await reply(2);
  assert.equal(out.length,1);
  assert.equal((await request("replies?return=account",sender)).letters.length,2);
});
