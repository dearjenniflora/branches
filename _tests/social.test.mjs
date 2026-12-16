// node --test _tests/social.test.mjs (Node 24). No network or persistent writes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { store } from "./store.mjs";
import { readdirSync } from "node:fs";
import questions from "../worker.js";
import accounts from "../_christmas/worker.mjs";

for (const origin of ["http://127.0.0.1:8000", "https://branches.dearjenniflora.com"]) {
  test("shared account, anonymous questions and private recovery at " + origin, async () => {
    const dir = new URL("../_christmas/migrations/", import.meta.url);
    const quota = { limit: () => ({ success: true }) };
    const postal = {
      DB: store(readdirSync(dir).filter(f => f.endsWith(".sql")).sort().map(f => new URL(f, dir))),
      SITE_ORIGIN: origin, VISITS: quota, WRITES: quota
    };
    const env = {
      DB: store(["../schema.sql", "../migrations/003_question_box_accounts.sql"].map(f => new URL(f, import.meta.url))),
      SITE_ORIGIN: origin,
      ACCOUNTS: { fetch: request => accounts.fetch(request, postal) }
    };
    async function call(path, data, token, status = 200) {
      const headers = { Origin: origin, "Content-Type": "application/json" };
      if (token) headers.Authorization = "Bearer " + token;
      const req = new Request("https://branches-api.dearjenniflora.com/" + path, {
        method: "POST", headers, body: JSON.stringify(data)
      });
      const response = path ? await accounts.fetch(req, postal) : await questions.fetch(req, env);
      assert.equal(response.status, status);
      return response.json();
    }
    const account = (op, username, token) =>
      call("christmas-api/account/" + op, { username, proof: "a".repeat(64) }, token);
    const box = (operation, args, token, status) =>
      call("", { action: "questionBox", operation, ...args }, token, status);
    const { token, friendNumber } = await account("register", "owner@example.org");
    assert.equal(friendNumber, 1);
    const { token: other, friendNumber: next } = await account("register", "friend@example.org");
    assert.equal(next, 2);
    const signup = username => ({username, proof:"a".repeat(64)});
    for (const name of ["owner", "ab..c@test.org", "x@y", "a@b.com@c.org"]) {
      await call("christmas-api/account/register", signup(name), null, 400);
    }
    await call("christmas-api/account/register", signup("OWNER@example.org"), null, 409);
    const { proof_hash, username } = postal.DB.prepare("SELECT * FROM postal_accounts WHERE rowid=1").first();
    assert.ok(!username.includes("@"));
    postal.DB.prepare("INSERT INTO postal_accounts(username,proof_hash) VALUES(?,?)").bind("legacy",proof_hash).run();
    assert.equal((await account("login", "legacy")).username, "legacy");
    const created = await box("create", { title: "来信" }, token, 201);
    assert.equal(created.ownerToken, undefined);
    const id = { boxId: created.id };
    await box("submit", { ...id, content: "最近好吗？", submitterId: "b".repeat(32) }, other, 201);
    assert.equal((await box("get", id)).questions.length, 0);
    await box("adminList", { ...id, username: "owner" }, other, 403);
    assert.equal((await box("mine", {}, other)).boxes.length, 0);
    await box("inbox", {}, null, 401);
    assert.deepEqual((await box("inbox", {}, other)).questions, []);
    const [letter] = (await box("inbox", {}, token)).questions;
    assert.equal(letter.content, "最近好吗？");
    assert.equal(letter.status, "pending");
    assert.ok(!("submitter_hash" in letter));
    assert.deepEqual((await box("inbox", { before: letter.cursor }, token)).questions, []);
    const device = { submitterId: "b".repeat(32) };
    const [receipt] = (await box("receipts", device)).receipts;
    assert.equal(receipt.answer, null);
    assert.ok(!("content" in receipt || "username" in receipt));
    assert.deepEqual((await box("receipts", { submitterId: "c".repeat(32) })).receipts, []);
    await account("logout", "owner", token);
    await box("adminList", id, token, 401);
    const login = await account("login", "OWNER@example.org");
    assert.equal(login.friendNumber, undefined);
    const again = login.token;
    assert.equal((await box("mine", {}, again)).boxes[0].pending, 1);
    const [q] = (await box("adminList", id, again)).questions;
    assert.equal(q.content, "最近好吗？");
    assert.ok(!("username" in q || "submitter_hash" in q));
    await box("answer", { ...id, questionId: q.id, answer: "很好" }, again);
    assert.equal((await box("get", id)).questions[0].answer, "很好");
    assert.equal((await box("receipts", device)).receipts[0].answer, "很好");
    assert.equal((await box("mine", {}, again)).boxes[0].pending, 0);
    const guest = await box("create", { title: "访客" }, null, 201);
    const link = { boxId: guest.id, ownerToken: guest.ownerToken };
    await box("bind", { boxId: guest.id }, other, 403);
    await box("bind", link, again);
    await box("bind", link, other, 409);
    assert.equal((await box("mine", {}, again)).boxes.length, 2);
    assert.equal((await box("summary", link)).pending, 0);
  });
}
