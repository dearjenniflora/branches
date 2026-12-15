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
  trees[id] = { name: data.name, key: data.key, account: data.viaAccount || undefined,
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
    if ((response.status === 401 || (response.status === 403 && path.split("/")[2]?.startsWith("owner"))) &&
        key && key === postalAccount()?.token) saveAccount(null);
    throw error;
  }
  return result;
}

export function countVisit(event = "page") {
  api("visits", { body: { visitorId, event } }).catch(() => {});
}

export function savedTrees() {
  return Object.entries(ownTrees())
    .filter(([id, tree]) => uuid.test(id) && keyPattern.test(tree?.key))
    .reverse();
}

export function latestOwnerLink() {
  const last = savedTrees()[0];
  return last ? activityLink("owner", last[0]) : null;
}

export async function createTree(data) {
  const existing = latestOwnerLink();
  if (existing) return existing;
  const name = String(data.get("name") || "").trim();
  if (!name) throw new Error("请输入你的名字。");
  const avatar = String(data.get("avatar") || "initial");
  const options = JSON.stringify([name, avatar]);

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
  const user = postalAccount();
  try {
    await api("trees", { body: payload, key: user?.token });
  } catch (error) {
    if (error.status !== 409) throw error;
    // A different tab or device may have planted the tree first. Only use
    // existing local keys or an authenticated account to recover access.
    pendingTree = undefined;
    try { sessionStorage.removeItem(storage + "pending-tree"); } catch {}
    if (user) {
      const account = await api("account", { key: user.token });
      if (postalAccount()?.token !== user.token) throw error;
      saveAccount(account);
    }
    const original = latestOwnerLink();
    if (original) return original;
    throw error;
  }
  const { id, ownerKey } = payload;
  remember(id, { name: payload.name, avatar: payload.avatar, key: user?.token || ownerKey, viaAccount: !!user });
  pendingTree = undefined;
  try {
    sessionStorage.removeItem(storage + "pending-tree");
    sessionStorage.setItem(storage + "planted", id);
  } catch {}
  return activityLink("owner", id, user ? undefined : ownerKey);
}

export function takePlantingReceipt(id) {
  try {
    if (sessionStorage.getItem(storage + "planted") !== id) return false;
    sessionStorage.removeItem(storage + "planted");
    return true;
  } catch { return false; }
}
