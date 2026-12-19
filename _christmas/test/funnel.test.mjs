import {test} from "node:test";
import assert from "node:assert/strict";
import {runtime} from "./local.mjs";
import worker from "../worker.mjs";

test("漏斗分路径跨日去重、保留失败标记、仅向管理员返回汇总",async()=>{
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
  const visitorId=crypto.randomUUID(), other=crypto.randomUUID();
  const step=(stage,actions=[],flow="qr",day)=>({stage,actions,flow,day});
  const push=(entries,id=visitorId,status=204)=>call("visits",{event:"progress",visitorId:id,entries},null,status);
  const report=(days="all")=>call("admin/funnel?days="+days,null,env.ADMIN_KEY);
  await call("admin/funnel",null,null,401);
  await call("admin/funnel?days=3",null,env.ADMIN_KEY,400);
  for(const bad of [step(9),step(1,["name"]),step(1,[],"group"),step(2,[],"constructor")]){
    await push([step(5),bad],visitorId,400);
  }
  assert.ok((await report()).paths.every(path=>path.steps[0].count===0));
  const yesterday=new Date(Date.now()-16*3600000).toISOString().slice(0,10);
  await push([step(5,["photo"],"qr",yesterday)]);
  await push([step(3,["invalid"]),step(2,[],"link")]);
  await push([step(2),step(3,["invalid"])]);
  await push([step(1,["loadError"])],other);
  const data=await report(), qr=data.paths.find(p=>p.id==="qr");
  assert.deepEqual(qr.steps.map(s=>s.count),[2,1,1,1,1]);
  assert.deepEqual(qr.actions.map(s=>s.count),[1,1,1,0,0,0]);
  assert.deepEqual(data.paths.find(p=>p.id==="link").steps.map(s=>s.count),[1,1,0,0,0]);
  assert.deepEqual((await report(1)).paths.find(p=>p.id==="qr").steps.map(s=>s.count),[2,1,1,0,0]);
  assert.equal(data.history.visitors,0);
  assert.ok(!JSON.stringify(data).includes(visitorId));
  assert.ok(!JSON.stringify(data).includes("browser"));
  assert.ok(Date.parse(data.started)>0);
  await call("visits",{visitorId,event:"qr"},null,204);
  await call("visits",{visitorId,event:"qr"},null,204);
  env.DB.prepare("INSERT INTO activity_daily(day,visitor_id,guest,qr,posters) VALUES (?,?,1,1,0)").bind(yesterday,other).run();
  assert.deepEqual({...((await report()).history)},{visitors:2,opens:3,complete:0});
});
