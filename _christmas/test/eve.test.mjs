import {test} from "node:test";
import assert from "node:assert/strict";
import {runtime} from "./local.mjs";
import worker from "../worker.mjs";
import {delivery, dispatch} from "../eve.mjs";
import {writeLetter} from "../compose.mjs";

test.beforeEach(t=>t.mock.timers.enable({apis:["Date"],now:delivery-86400000}));
const uuid=()=>crypto.randomUUID();
async function fixture() {
  const env=runtime();
  async function request(path,key,body,status=200) {
    const req=new Request("http://localhost/christmas-api/"+path,{
      method:body?"POST":"GET",headers:{origin:env.SITE_ORIGIN,authorization:key?"Bearer "+key:"","content-type":"application/json"},
      body:JSON.stringify(body)
    });
    const res=await worker.fetch(req,env);
    const data=await res.json();
    assert.equal(res.status,status,JSON.stringify(data));
    return data;
  }
  async function tree() {
    const id=uuid(),ownerKey=uuid().replaceAll("-","").repeat(2);
    await request("trees",null,{id,visitorId:uuid(),ownerKey,name:"小满"},201);
    return {id,ownerKey,path:"trees/"+id+"/"};
  }
  return {env,request,tree,...await tree()};
}
const profile={action:"open",author:"星野",call:"小满",story:"一起去看雪",consent:true,kind:"dream",code:"EVE-DEMO"};
test("普通树、共谋授权、截邮、重复投递和导出",async()=>{
  const {env,request,tree,id,ownerKey:key,path}=await fixture();
  const owner=()=>request(path+"owner",key);
  assert.equal((await owner()).hasEve,undefined);
  await request(path+"eve","a".repeat(64),profile,403);
  await request(path+"eve",key,{...profile,code:"BAD"},409);
  await request(path+"eve",key,profile,201);
  const other=await tree();
  await request(other.path+"eve",other.ownerKey,profile,409);
  const ordinary=await request(path);
  assert.deepEqual(ordinary,{name:"小满",greeting:""});
  const info=()=>request(path+"eve",key);
  const invite=(await info()).invite;
  await request(path+"confidant",key,undefined,410);
  await request(other.path+"confidant",invite,undefined,410);
  assert.deepEqual(await request(path+"confidant",invite),{ai:false});
  const note={visitorId:uuid(),requestId:uuid(),memory:"她会给流浪猫留一盏灯。",ai:false,consent:true};
  await request(path+"confidant",invite,note,409);
  await request(path+"messages",null,{requestId:note.requestId,visitorId:note.visitorId,body:"普通私信不会用于生成",shareOk:true},201);
  await request(path+"confidant",invite,{...note,consent:false},400);
  await request(path+"confidant",invite,note);
  await request(path+"confidant",invite,note,409);
  assert.equal((await info()).count,1);
  assert.ok(!JSON.stringify([await info(),await owner()]).includes("流浪猫"));
  assert.ok(!JSON.stringify(await owner()).includes("星野"));
  await dispatch(env,delivery-60000);
  assert.equal((await owner()).messages.length,1);
  await dispatch(env,delivery);
  await dispatch(env,delivery);
  assert.equal((await owner()).messages.length,2);
  const delivered=(await owner()).messages[0];
  assert.match(delivered.body,/流浪猫/);
  assert.doesNotMatch(delivered.body,/普通私信/);
  assert.equal(delivered.author,"星野");
  assert.deepEqual(JSON.parse(delivered.eve_card).memories,[note.memory]);
  await request(path+"confidant",invite,undefined,410);
  env.DB.prepare("INSERT INTO payments VALUES('test',?,490,'2026-12-24')").bind(id).run();
  await request(path+"publish",key,{published:true});
  assert.doesNotMatch(JSON.stringify(await request(path+"lights")),/流浪猫|星野|eve_card/);
  env.DB.prepare("INSERT INTO album_purchases VALUES(?,'test',299,'2026-12-24')").bind(id).run();
  assert.match((await request(path+"album",key)).html,/星野/);
});
test("撤回保留资格，旧邀请失效，正式环境禁止模拟投递",async()=>{
  const {env,request,path,ownerKey:key}=await fixture();
  const action=a=>request(path+"eve",key,{action:a});
  await request(path+"eve",key,profile,201);
  const old=(await request(path+"eve",key)).invite;
  await action("rotate");
  await request(path+"confidant",old,undefined,410);
  await action("cancel");
  await request(path+"eve",key,{...profile,code:"",kind:"idol"},201);
  env.EVE_DEMO="0";
  await request(path+"eve",key,{action:"deliver"},409);
  await dispatch(env,delivery);
  assert.match((await request(path+"owner",key)).messages[0].body,/掌声/);
});
test("无模型回退不冒充朋友，保留关系语气和字数限制",async()=>{
  for (const kind of ["dream","idol","fave"]) {
    const p={...profile,call:"星".repeat(16),kind,story:"雪".repeat(120)};
    const empty=await writeLetter({},p,[]);
    assert.ok(!empty.body.includes("朋友") && [...empty.body].length<=360);
    const letter=await writeLetter({},p,["喵".repeat(120)]);
    assert.ok([...letter.body].length<=360);
  }
});
test("开启 AI 后只发送授权登记字段和纸条，普通祝福、凭证不出站",async t=>{
  const {env,request,path,ownerKey:key}=await fixture();
  Object.assign(env,{EVE_MODEL:"stub",EVE_API_KEY:"mock",EVE_ENDPOINT:"https://example.invalid"});
  await request(path+"eve",key,{...profile,ai:true},201);
  const {invite}=await request(path+"eve",key);
  const note={visitorId:uuid(),requestId:uuid(),memory:"她总帮我带早餐",ai:true,consent:true};
  await request(path+"messages",null,{visitorId:note.visitorId,requestId:note.requestId,body:"普通朋友的秘密"},201);
  await request(path+"confidant",invite,{...note,ai:false},400);
  await request(path+"confidant",invite,note);
  let payload;
  const stub=t.mock.method(globalThis,"fetch",async(_url,opts)=>{
    payload=JSON.parse(opts.body);
    const text={body:"小满，听说你每天都把早餐带给朋友。明早我也想把热牛奶和刚烤好的面包放在你门前。你可以安心再多睡十分钟，等醒了我就来敲门。圣诞快乐。",audio:"小满，圣诞快乐。"};
    return Response.json({choices:[{message:{content:JSON.stringify(text)}}]});
  });
  await dispatch(env,delivery-1000);
  await dispatch(env,delivery);
  assert.equal(stub.mock.callCount(),1);
  assert.deepEqual(JSON.parse(payload.messages[1].content),{kind:"dream",author:"星野",call:"小满",story:"一起去看雪",style:"",ai:true,memory:[note.memory]});
  assert.match((await request(path+"owner",key)).messages[0].body,/热牛奶/);
});
