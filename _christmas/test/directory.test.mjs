import {test} from "node:test";
import assert from "node:assert/strict";
import {runtime} from "./local.mjs";
import worker from "../worker.mjs";
test("Email entry, password protection, encrypted directory and admin-only reveal", async () => {
  const env = runtime();
  env.ADMIN_KEY = "a".repeat(64);
  env.ADMIN_ATTEMPTS = env.VISITS;
  env.POSTAL_DIRECTORY_KEY = "c".repeat(64);
  const call = async (path, key, body, status = 200) => {
    const res = await worker.fetch(new Request(env.SITE_ORIGIN + "/christmas-api/" + path, {
      method:body ? "POST" : "GET", body:body ? JSON.stringify(body) : undefined,
      headers:{Origin:env.SITE_ORIGIN,Authorization:"Bearer " + (key || ""),"Content-Type":"application/json"}
    }), env);
    assert.equal(res.status, status, path);
    assert.match(res.headers.get("cache-control"), /no-store/);
    return res.json();
  };
  const creds = {username:"Owner@example.org",proof:"b".repeat(64)};
  const entry = "account/enter", list = "admin/accounts", reveal = list+"?friend=1";
  const user = await call(entry,null,creds);
  assert.equal(user.friendNumber,1);
  const id = crypto.randomUUID();
  await call("trees",user.token,{id,visitorId:crypto.randomUUID(),name:"青松",ownerKey:"1".repeat(64)},201);
  assert.equal((await call("trees/"+id+"/owner",user.token)).bound,true);
  assert.equal((await call("trees/"+id)).bound,undefined);
  const again = await call(entry,null,{...creds,username:creds.username.toLowerCase()});
  assert.equal(again.friendNumber,undefined);
  assert.equal(again.trees[0].id,id);
  await call(entry,null,{...creds,proof:"d".repeat(64)},401);
  await call(entry,null,{...creds,username:"legacyname"},401);
  await call(entry,null,{...creds,username:"a@invalid"},400);
  await call(list,user.token,null,401);
  await call(reveal,user.token,null,401);
  const result = await call(list,env.ADMIN_KEY);
  assert.equal(result.rows.length,1);
  assert.equal(result.rows[0].masked,"ow***@example.org");
  assert.equal(result.rows[0].trees,"青松");
  assert.doesNotMatch(JSON.stringify(result),/owner@|sealed_email|proof_hash|username/i);
  assert.doesNotMatch(JSON.stringify(env.DB.prepare("SELECT * FROM postal_contacts").all()),/example.org/);
  assert.equal((await call(reveal,env.ADMIN_KEY)).email,"owner@example.org");
  env.DB.prepare("DELETE FROM postal_contacts").run();
  await call(entry,null,{...creds,proof:"e".repeat(64)},401);
  await call(reveal,env.ADMIN_KEY,null,404);
  await call(entry,null,creds);
  assert.equal((await call(reveal,env.ADMIN_KEY)).email,"owner@example.org");
});
