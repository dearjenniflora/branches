"use strict";
const $ = selector => document.querySelector(selector);
const setText = (selector, text) => { $(selector).textContent = text; };
let adminKey = "";
// Unique salt for this single administrator. Keep in sync with admin_password.py.
async function derive(password) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bytes = await crypto.subtle.deriveBits({
    name: "PBKDF2", hash: "SHA-256", iterations: 600000,
    salt: encoder.encode("wish-tree:6b4ca29b315d9ace40e0974c0e5f3505")
  }, key, 256);
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
}
const base = ["localhost","127.0.0.1"].includes(location.hostname)
  ? "http://127.0.0.1:8787/wish-api/"
  : "https://branches-api.dearjenniflora.com/wish-api/";
async function api(path, { key, body }) {
  const response = await fetch(base + path, {
    method: body ? "POST" : "GET", cache: "no-store", redirect: "error", credentials: "omit",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "操作失败。");
  return data;
}
function onSubmit(selector, handle) {
  const form = $(selector);
  const submit = form.querySelector("button");
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    const status = form.querySelector(".form-status");
    status.textContent = "";
    try { await handle(new FormData(form)); }
    catch (error) { status.textContent = error.message; }
    finally { submit.disabled = false; }
  };
}
const wishApi = body => api("admin/wish", { key: adminKey, body });
async function refreshWish(initial = false) {
  const stats = await wishApi();
  if (initial) $("#store-link").value = stats.url || "";
  setText("#wish-stats", `已生成 ${stats.issued} · 未兑换 ${stats.unused} · 已绑定 ${stats.active} · 已作废 ${stats.revoked}`);
  setText("#batches", stats.batches.map(b => b.batch + "　未兑换 " + b.unused + " / " + b.issued).join("\n"));
}
onSubmit("#login", async data => {
  adminKey = await derive(data.get("key"));
  $("#key").value = "";
  await refreshWish(true);
  $("#login").hidden = true;
  $("#wish-admin").hidden = $("#logout").hidden = false;
});
$("#logout").onclick = () => location.reload();
$("#refresh").onclick = () => refreshWish().catch(error => setText("#wish-stats", error.message));
window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
  onSubmit("#issue-code", async data => {
    if (!$("#issued").hidden && !confirm("已保存上一批兑换码？继续将替换当前列表。")) return;
    const { codes, batch } = await wishApi({ action: "issue", count: Number(data.get("count")) });
    const text = codes.map(code => "🎄 心愿圣诞树兑换码 " + code + " 打开 https://branches.dearjenniflora.com/wish-tree/ 粘贴兑换，限一个常用浏览器。").join("\n");
    $("#codes").value = text;
    const link = $("#download-codes");
    if (link.href) URL.revokeObjectURL(link.href);
    link.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    link.download = "心愿圣诞树兑换码-" + batch + ".txt";
    $("#issued").hidden = false;
    await refreshWish();
  });
  onSubmit("#wish-store", async data => {
    const url = data.get("url").trim();
    if (!confirm(url ? "确认已配置 1.99 元商品与发码方式，并公开这个购买链接？" : "确认关闭购买入口？")) return;
    await wishApi({ action: "store", url });
    setText("#wish-store .form-status", url ? "购买链接已发布。" : "购买入口已关闭。");
  });
  onSubmit("#manage-code", async data => {
    const action = data.get("action");
    if (!confirm(action === "reset" ? "确认重置这个码的绑定？" : "永久作废这个码？此操作无法撤销。")) return;
    await wishApi({ action, code: data.get("code") });
    $("#manage-code").reset();
    setText("#manage-code .form-status", "已处理。");
    await refreshWish();
  });

onSubmit("#password-form", async data => {
  if (data.get("next") !== data.get("repeat")) throw new Error("两次输入的新密码不一致。");
  if (!data.get("next").trim()) throw new Error("密码不能全为空格。");
  if (await derive(data.get("current")) !== adminKey) throw new Error("当前密码不正确。");
  const nextKey = await derive(data.get("next"));
  await wishApi({ action: "password", nextKey });
  adminKey = nextKey;
  $("#password-form").reset();
  setText("#password-form .form-status", "密码已更新，其他页面请重新登录。");
});
