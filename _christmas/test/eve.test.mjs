import {test} from "node:test";
import assert from "node:assert/strict";
import {runtime} from "./local.mjs";
import worker from "../worker.mjs";
import {delivery, dispatch} from "../eve.mjs";
import {generate} from "../deepseek.mjs";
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
    const {token}=await request("account/register",null,{username:id+"@example.org",proof:"c".repeat(64)});
    await request("trees",token,{id,visitorId:uuid(),ownerKey,name:"小满"},201);
    return {id,ownerKey:token,path:"trees/"+id+"/"};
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
  const note={invite,visitorId:uuid(),requestId:uuid(),memory:"她会给流浪猫留一盏灯。",ai:false,consent:true};
  await request(path+"confidant",key,note,409);
  await request(path+"messages",key,{requestId:note.requestId,visitorId:note.visitorId,body:"普通私信不会用于生成",shareOk:true},201);
  await request(path+"confidant",key,{...note,consent:false},400);
  await request(path+"confidant",key,note);
  await request(path+"confidant",key,note,409);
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
  env.EVE_WRITER={compose:material=>generate("mock",material)};
  await request(path+"eve",key,{...profile,ai:true},201);
  const {invite}=await request(path+"eve",key);
  const note={invite,visitorId:uuid(),requestId:uuid(),memory:"她总帮我带早餐",ai:true,consent:true};
  await request(path+"messages",key,{visitorId:note.visitorId,requestId:note.requestId,body:"普通朋友的秘密"},201);
  await request(path+"confidant",key,{...note,ai:false},400);
  await request(path+"confidant",key,note);
  let payload;
  const stub=t.mock.method(globalThis,"fetch",async(_url,opts)=>{
    payload=JSON.parse(opts.body);
    const text={body:"小满，听说你每天都把早餐带给朋友。明早我也想把热牛奶和刚烤好的面包放在你门前。你可以安心再多睡十分钟，等醒了我就来敲门。圣诞快乐。",audio:"小满，圣诞快乐。"};
    return Response.json({choices:[{message:{content:JSON.stringify(text)}}]});
  });
  await dispatch(env,delivery-1000);
  await dispatch(env,delivery);
  assert.equal(stub.mock.callCount(),1);
  assert.deepEqual(JSON.parse(payload.messages[1].content),{kind:"dream",寄件人即信里的我:"星野",收信人即信里的你:"小满",story:"收信人口述（原话里的我就是小满）「一起去看雪」",style:"",memory:["朋友谈收信人小满「"+note.memory+"」"]});
  const msg=(await request(path+"owner",key)).messages[0];
  assert.match(msg.body,/热牛奶/);
  assert.ok(JSON.parse(msg.eve_card).generated);
  assert.equal(payload.model,"deepseek-flash");
  assert.equal(payload.response_format.type,"json_object");
});
test("未授权不用模型，朋友必须同意 AI 用途，截邮前不生成",async t=>{
  const {env,request,path,ownerKey:key}=await fixture();
  const compose=t.mock.fn(async()=>({body:"你留在公交车最后一排的那盏小灯，我记得。有时候，等人的人也值得被人等。圣诞快乐，今晚还想和你一起听那首歌。",audio:"今天换我来等你。"}));
  env.EVE_WRITER={compose};
  assert.equal((await request(path+"eve",key)).ai,true);
  await request(path+"eve",key,{...profile,style:"不发送的设定"},201);
  const info=await request(path+"eve",key);
  assert.equal(info.usesAI,false);
  assert.deepEqual(await request(path+"confidant",info.invite),{ai:false});
  await dispatch(env,delivery);
  assert.equal(compose.mock.callCount(),0);
  assert.equal(JSON.parse((await request(path+"owner",key)).messages[0].eve_card).generated,false);
});
test("不发空信、不重复称呼，异常或不合适的输出重试后回退", async t=>{
  const personal={...profile,ai:true,kind:"idol",style:"不暧昧"};
  const body="小满，你留在公交车最后一排的那盏小灯，我记得。等人的人也值得被人等。圣诞快乐，今晚这首歌送给你和所有支持我的人。";
  const fn=t.mock.fn(async()=>({body,audio:"小满，圣诞快乐。"}));
  const out=await writeLetter({EVE_WRITER:{compose:fn}},personal,[]);
  assert.equal(out.generated,true);
  assert.equal(out.audio,"小满，圣诞快乐。");
  assert.deepEqual(fn.mock.calls[0].arguments[0].memory,[]);
  assert.equal(fn.mock.calls[0].arguments[0].code,undefined);
  const bad=t.mock.fn(async()=>({body:body+"亲爱的老婆",audio:"晚安。"}));
  const safe=await writeLetter({EVE_WRITER:{compose:bad}},personal,[]);
  assert.equal(safe.generated,false);
  assert.equal(bad.mock.callCount(),2);
  assert.match(safe.body,/掌声/);
  const down=t.mock.fn(async()=>{throw Error("timeout")});
  assert.equal((await writeLetter({EVE_WRITER:{compose:down}},personal,[])).generated,false);
  assert.equal(down.mock.callCount(),2);
});
