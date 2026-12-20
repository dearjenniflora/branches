import {test} from "node:test";
import assert from "node:assert/strict";
import {runtime} from "./local.mjs";
import worker from "../worker.mjs";

test("访客明细按浏览器去重，保留原版付费指标和匿名边界",async()=>{
  const env=runtime();
  env.ADMIN_KEY="a".repeat(64);
  env.ADMIN_ATTEMPTS=env.VISITS;
  async function call(path,body,key,status=200){
    const response=await worker.fetch(new Request("http://localhost/christmas-api/"+path,{
      method:body?"POST":"GET",headers:{origin:env.SITE_ORIGIN,"user-agent":"MicroMessenger/8.0",
        authorization:key?"Bearer "+key:"","content-type":"application/json"},
      body:body?JSON.stringify(body):undefined
    }),env);
    assert.equal(response.status,status,path);
    if (status!==204) return response.json();
  }
  const visitorId=crypto.randomUUID(), id=crypto.randomUUID();
  for(const event of ["qr","page","poster"]) await call("visits",{event,page:"owner",visitorId},null,204);
  const {token}=await call("account/register",{username:"visits@example.org",proof:"d".repeat(64)});
  await call("trees",{visitorId,id,ownerKey:"b".repeat(64),name:"松果",avatar:"initial"},token,201);
  await call("trees/"+id+"/messages",{visitorId,requestId:crypto.randomUUID(),author:"隐藏",body:"私人内容"},token,201);
  await call("admin/visitors",null,null,401);
  const data=await call("admin/visitors?filter=qr&q="+encodeURIComponent("松果"),null,env.ADMIN_KEY);
  assert.equal(data.rows.length,1);
  const entry=data.rows[0];
  assert.equal(entry.views,2);
  assert.equal(entry.posters,1);
  assert.equal(entry.environment,"微信内");
  assert.equal(entry.trees[0].name,"松果");
  assert.ok(![visitorId,id,"私人内容","隐藏"].some(v=>JSON.stringify(data).includes(v)));
  const timeline="admin/visitors?visitor="+entry.code;
  await call(timeline,null,null,401);
  const days=await call(timeline,null,env.ADMIN_KEY);
  assert.equal(days.rows[0].qr_views,1);
  const {total}=await call("admin/stats",null,env.ADMIN_KEY);
  assert.equal(total.visits,2);
  assert.equal(total.visitors,1);
  assert.equal(total.paid_users,0);
  assert.equal(total.revenue_fen,0);
});
