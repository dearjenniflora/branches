// node --test _tests/social.test.mjs (Node 24). No network or persistent writes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import questions from "../worker.js";
import accounts from "../_christmas/worker.mjs";

function store(files) {
  const db = new DatabaseSync(":memory:");
  for (const file of files) db.exec(readFileSync(file, "utf8"));
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      let args = [];
      return {
        bind(...values) { args = values; return this; },
        first() { return statement.get(...args) || null; },
        all() { return { results: statement.all(...args) }; },
        run() { return { meta: statement.run(...args) }; }
      };
    },
    batch(statements) {
      db.exec("BEGIN");
      try {
        const results = statements.map(s => s.run());
        db.exec("COMMIT");
        return results;
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    }
  };
}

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
    const { token } = await account("register", "owner");
    const other = (await account("register", "friend")).token;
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
    const again = (await account("login", "owner")).token;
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
