import {test} from "node:test";
import assert from "node:assert/strict";
import {runtime} from "./local.mjs";
import worker from "../worker.mjs";
import { wavHeader, maxBytes } from "../../christmas/voice-format.js";
test("Voice-only delivery is private, retry-safe and playable in offline exports",async()=>{
  const env=runtime(), files=new Map();
  env.PHOTO_UPLOADS=env.WRITES;
  env.PHOTOS={
    put:(key,data)=>files.set(key,data),
    get:key=>files.has(key)?{body:files.get(key),arrayBuffer:async()=>files.get(key).buffer}:null,
    delete:key=>files.delete(key)
  };
  async function call(path, token, body, expected=200) {
    const headers={Origin:env.SITE_ORIGIN};
    if (token) headers.Authorization="Bearer "+token;
    if (body && !(body instanceof FormData)) {
      headers["Content-Type"]="application/json";
      body=JSON.stringify(body);
    }
    const req=new Request(env.SITE_ORIGIN+"/christmas-api/"+path,{method:body?"POST":"GET",headers,body});
    if (body instanceof FormData) req.headers.set("Content-Length",(await req.clone().arrayBuffer()).byteLength);
    const response=await worker.fetch(req,env);
    assert.equal(response.status,expected,path);
    return response;
  }
  const login=async name=>(await (await call("account/enter",null,{username:name+"@example.org",proof:"c".repeat(64)})).json()).token;
  const owner=await login("owner"), sender=await login("sender");
  const id=crypto.randomUUID(), visitorId=crypto.randomUUID(), prefix="trees/"+id+"/";
  await call("trees",owner,{id,visitorId,name:"冬雪",ownerKey:"a".repeat(64)},201);
  function send(bytes,requestId,status) {
    const form=new FormData();
    form.append("requestId",requestId);
    form.append("visitorId",visitorId);
    form.append("body","");
    form.append("author","");
    form.append("voice",new Blob([bytes],{type:"audio/wav"}),"private.wav");
    return call(prefix+"photo-message",sender,form,status);
  }
  const wave=new Uint8Array(32044);
  await send(wave,crypto.randomUUID(),400);
  await send(new Uint8Array(maxBytes+2),crypto.randomUUID(),400);
  assert.equal(files.size,0);
  wave.set(wavHeader(wave.length));
  for(let n=0;n<3;n++){
    const requestId=crypto.randomUUID();
    await send(wave,requestId,201);
    if (!n) await send(wave,requestId,200);
  }
  assert.equal(files.size,3);
  const {messages}=await (await call(prefix+"owner",owner)).json();
  assert.equal(messages.length,3);
  assert.ok(messages.every(m=>m.has_voice && !m.has_photo && m.can_reply && !m.voice_key));
  const voice=prefix+"voice?message="+messages[0].id;
  await call(voice,sender,undefined,403);
  const media=await call(voice,owner);
  assert.equal(media.headers.get("Content-Type"),"audio/wav");
  assert.deepEqual(new Uint8Array(await media.arrayBuffer()),wave);
  await call(prefix+"album",owner,undefined,403);
  env.DB.prepare("INSERT INTO album_purchases VALUES(?,'test',299,datetime('now'))").bind(id).run();
  const page=await (await call(prefix+"album",owner)).json();
  assert.equal(page.count,2);
  const final=await (await call(prefix+"album?before="+page.nextBefore,owner)).json();
  assert.equal(final.count,1);
  assert.equal(final.nextBefore,null);
  const html=page.html+final.html;
  assert.equal(html.match(/data:audio\/wav;base64,/g).length,3);
  assert.ok(html.includes("media-src data:") && html.endsWith("</html>"));
});
