// Older cached branch pages still call this export directly.
export async function mountTreeCustomization(form) {
  const profile = await import("./profile.js?v=5");
  if (form.isConnected) profile.mountTreeCustomization(form);
}

const local = ["localhost", "127.0.0.1"].includes(location.hostname);
const apiBase = local
  ? "http://127.0.0.1:8787/christmas-api/"
  : "https://branches-api.dearjenniflora.com/christmas-api/";
export const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;
export const keyPattern = /^[\da-f]{64}$/;
const storage = "branches.christmas.";
let pendingTree;

function saved(key) {
  try { return localStorage.getItem(storage + key); } catch { return null; }
}

function keep(key, value) {
  try {
    localStorage.setItem(storage + key, value);
    return true;
  } catch { return false; }
}

export function ownTrees() {
  try { return JSON.parse(saved("trees")) || {}; } catch { return {}; }
}

export function postalAccount() {
  try {
    const user = JSON.parse(saved("account"));
    return keyPattern.test(user?.token) ? user : null;
  } catch { return null; }
}

// Keep tree entries compatible with the wish tree, which also reads this store.
// Only replace guest credentials after the server has confirmed the binding.
export function saveAccount(user) {
  const trees = ownTrees();
  for (const [id, tree] of Object.entries(trees)) if (tree.account) delete trees[id];
  for (const { id, name } of user?.trees || []) {
    trees[id] = { name, key: user.token, account: true };
  }
  if (!keep("account", JSON.stringify(user ? { token: user.token, username: user.username } : null)) ||
      !keep("trees", JSON.stringify(trees))) throw new Error("无法保存登录，请允许浏览器使用本地存储。");
}

export function remember(id, data) {
  const trees = ownTrees();
  // Only the title needs a marker here. Keep photos out of the local key store.
  if (data.viaAccount && data.key !== postalAccount()?.token) return false;
  if (trees[id]?.account && !data.viaAccount) return true;
  trees[id] = { name: data.name, key: data.key, account: data.viaAccount || undefined, bound: data.bound || undefined,
    avatar: data.avatar ? true : undefined };
  return keep("trees", JSON.stringify(trees));
}

export let visitorId = saved("visitor");
if (!uuid.test(visitorId)) {
  visitorId = randomUuid();
  keep("visitor", visitorId);
}

export function randomUuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

function secret() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte =>
    byte.toString(16).padStart(2, "0")).join("");
}

export function activityLink(mode, id, key) {
  const url = new URL("./", import.meta.url);
  url.searchParams.set(mode, id);
  if (key) url.hash = key;
  return url;
}

export async function api(path, { body, key, csv, photo } = {}) {
  let response;
  const controller = new AbortController();
  const multipart = body instanceof FormData;
  const timer = setTimeout(() => controller.abort(), multipart || photo ? 30000 : 12000);
  try {
    const headers = {};
    if (body && !multipart) headers["Content-Type"] = "application/json";
    if (key) headers.Authorization = "Bearer " + key;
    response = await fetch(apiBase + path, {
      method: body ? "POST" : "GET",
      headers,
      body: multipart ? body : JSON.stringify(body),
      credentials: "omit",
      keepalive: path === "visits",
      signal: controller.signal
    });
  } catch {
    throw new Error("暂时连不上圣诞邮局，请检查网络后重试。");
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 204) return;
  if ((csv || photo) && response.ok) return response.blob();
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    const error = new Error(result?.error || "邮局暂时忙，请稍后再试。");
    error.status = response.status;
    // A single tree's access denial does not invalidate the signed-in account.
    if (response.status === 401 && key && key === postalAccount()?.token) saveAccount(null);
    throw error;
  }
  return result;
}

export function countVisit(event = "page") {
  const params = new URLSearchParams(location.search);
  const page = location.pathname === "/" ? "landing" : params.has("lights") ? "lights" :
    params.has("owner") || params.has("t") ? "owner" : undefined;
  api("visits", { body: { visitorId, event, page } }).catch(() => {});
}

export function savedTrees() {
  return Object.entries(ownTrees())
    .filter(([id, tree]) => uuid.test(id) && keyPattern.test(tree?.key) && !tree.missing)
    .reverse();
}

export function isMissingTree(error) {
  return error.status === 404 && error.message === "找不到这棵树，请检查分享链接。";
}

// A reset may leave several local shortcuts. Keep the keys for a possible
// restore, but don't automatically reopen a tree the postal API confirmed gone.
export async function refreshShortcuts(missingId) {
  if (postalAccount()) await restoreAccountTrees();
  for (const [id, entry] of savedTrees()) {
    if (id !== missingId) {
      try {
        await api("trees/" + id);
        return activityLink("owner", id);
      } catch (error) {
        if (!isMissingTree(error)) throw error;
      }
    }
    const trees = ownTrees();
    if (trees[id]?.key !== entry.key) continue;
    trees[id].missing = true;
    if (!keep("trees", JSON.stringify(trees))) throw new Error("请允许浏览器保存网站数据后重试。");
  }
  return latestOwnerLink();
}

export function latestOwnerLink() {
  const last = savedTrees()[0];
  return last ? activityLink("owner", last[0]) : null;
}

// Recover a missing tree list only from a server-verified session. Never use a
// visitor ID, nickname or public tree link as proof of ownership.
export async function restoreAccountTrees() {
  const session = postalAccount();
  if (!session) return;
  let account;
  try {
    account = await api("account", { key: session.token });
  } catch (error) {
    if (error.status === 401) return;
    throw error;
  }
  if (postalAccount()?.token !== session.token) return;
  saveAccount(account);
  return account;
}

// Keep drafts, avatars and attachments in the current page while authenticating.
// Only retry after a session rejection, which the server returns before any write.
export async function asMember(intent, action) {
  const session = postalAccount();
  if (session) {
    try { return await action(session); }
    catch (error) {
      if (error.status !== 401 || postalAccount()) throw error;
    }
  }
  const { requestLogin } = await import("./account.js?v=13");
  const user = await requestLogin(intent);
  if (postalAccount()?.token !== user.token) throw new Error("账号已切换，请重新确认。");
  return action(user);
}

export function createTree(data) {
  return asMember("种树", user => plant(data, user));
}

async function plant(data, user) {
  const existing = latestOwnerLink();
  if (existing) return existing;
  const name = String(data.get("name") || "").trim();
  if (!name) throw new Error("请输入你的名字。");
  const avatar = String(data.get("avatar") || "initial");
  const options = JSON.stringify([user.username, name, avatar]);

  if (!pendingTree) {
    try { pendingTree = JSON.parse(sessionStorage.getItem(storage + "pending-tree")); } catch {}
  }
  if (!pendingTree || pendingTree.options !== options) {
    const payload = {
      id: randomUuid(), ownerKey: secret(), name, visitorId, avatar
    };
    pendingTree = { options, payload };
  }
  try { sessionStorage.setItem(storage + "pending-tree", JSON.stringify(pendingTree)); } catch {}
  const payload = pendingTree.payload;
  try {
    await api("trees", { body: payload, key: user.token });
    if (journeys.has("plant")) {
      progress("plant",4);
      passProgress("plant",payload.id);
      for (const flow of ["qr","link"]) {
        if (resumeProgress(flow,"create",5)) progress(flow,5,"planted");
      }
    }
  } catch (error) {
    progress("plant",0,"error");
    if (error.status !== 409) throw error;
    // A different tab or device may have planted the tree first. Only use
    // existing local keys or an authenticated account to recover access.
    pendingTree = undefined;
    try { sessionStorage.removeItem(storage + "pending-tree"); } catch {}
    const account = await api("account", { key: user.token });
    if (postalAccount()?.token !== user.token) throw error;
    saveAccount(account);
    const original = latestOwnerLink();
    if (original) return original;
    throw error;
  }
  const { id } = payload;
  remember(id, { name: payload.name, avatar: payload.avatar, key: user.token, viaAccount: true });
  pendingTree = undefined;
  try {
    sessionStorage.removeItem(storage + "pending-tree");
    sessionStorage.setItem(storage + "planted", id);
  } catch {}
  return activityLink("owner", id);
}

export function takePlantingReceipt(id) {
  try {
    if (sessionStorage.getItem(storage + "planted") !== id) return false;
    sessionStorage.removeItem(storage + "planted");
    return true;
  } catch { return false; }
}

// Keep progress separate from page views. Record only the furthest stage
// reached on this page and an allowlisted set of optional actions.
const journeys = new Map();
const queued = new Set();
let flushTimer;
function flushProgress() {
  clearTimeout(flushTimer);
  if (!queued.size) return;
  const entries = Array.from(queued, flow => {
    const {day,stage,actions} = journeys.get(flow);
    return {flow,day,stage,actions:[...actions]};
  });
  queued.clear();
  api("visits", {body:{visitorId,event:"progress",entries}}).catch(()=>{});
}
export function progress(flow, stage, action) {
  let record = journeys.get(flow);
  if (!record) {
    if (!stage) return;
    record = {stage:0,day:new Date(Date.now()+28800000).toISOString().slice(0,10),actions:new Set()};
    journeys.set(flow,record);
  }
  if (stage <= record.stage && (!action || record.actions.has(action))) return;
  record.stage = Math.max(stage, record.stage);
  if (action) record.actions.add(action);
  if (!queued.size) flushTimer = setTimeout(flushProgress,150);
  queued.add(flow);
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide",flushProgress);
  document.addEventListener("visibilitychange",()=>{ if (document.hidden) flushProgress(); });
}

export function watchPlant(form) {
  if (!form || form.dataset.measured) return;
  form.dataset.measured = "1";
  progress("plant",1);
  form.addEventListener("input",()=>{ if (form.elements.name.value.trim()) progress("plant",2); });
  form.addEventListener("submit",()=>{ if (form.elements.name.value.trim()) progress("plant",3); });
  form.querySelector("#postalDemo")?.addEventListener("click",()=>progress("plant",0,"demo"));
  document.querySelector('a[href="/custom/"]')?.addEventListener("click",()=>progress("plant",0,"custom"));
}

// Only resume an actual transition on this tab. Never send the tree reference.
export function passProgress(flow, tree) {
  const record = journeys.get(flow);
  if (!record) return;
  try {
    if (tree === "create") sessionStorage.removeItem(storage+"path."+(flow==="qr"?"link":"qr"));
    sessionStorage.setItem(storage+"path."+flow, JSON.stringify({tree,day:record.day,until:Date.now()+1800000}));
  } catch {}
}
export function resumeProgress(flow,tree,stage) {
  try {
    const key=storage+"path."+flow;
    const previous=JSON.parse(sessionStorage.getItem(key));
    if (!previous || previous.tree!==tree || previous.until<Date.now()) return false;
    sessionStorage.removeItem(key);
    journeys.set(flow,{day:previous.day,stage:0,actions:new Set()});
    progress(flow,stage);
    return true;
  } catch { return false; }
}
