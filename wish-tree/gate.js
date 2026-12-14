import { openingText } from "./opening.js?v=1";
const el = id => document.getElementById(id);
const base = ["localhost","127.0.0.1"].includes(location.hostname)
  ? "http://127.0.0.1:8787/wish-api/"
  : "https://branches-api.dearjenniflora.com/wish-api/";
const storage = "branches.wish.access.v1";
function saved() {
  try { return localStorage.getItem(storage); } catch { return null; }
}
function deviceKey() {
  const key = saved() || Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,"0")).join("");
  try {
    localStorage.setItem(storage, key);
    if (saved() === key) return key;
  } catch {}
  throw new Error("请允许浏览器保存网站数据后再兑换。");
}
async function request(path, init = {}) {
  const signal = new AbortController();
  const timer = setTimeout(() => signal.abort(), 25000);
  try {
    const response = await fetch(base + path, { ...init, signal: signal.signal, cache: "no-store", credentials: "omit" });
    const data = await response.json();
    if (response.status === 403 && path === "experience") return null;
    if (!response.ok) throw new Error(data.error || "暂时无法核验，请稍后重试。");
    return data;
  } catch (error) {
    if (error.name === "Error") throw error;
    throw new Error("网络连接失败，请刷新重试，无需重复购买。");
  } finally { clearTimeout(timer); }
}
async function enter(access) {
  const content = await request("experience", { headers: { Authorization: "Bearer " + access } });
  if (!content) return false;
  showTree(content.html);
  return true;
}
function showTree(html) {
  if (!html?.startsWith("<!doctype html>")) throw new Error("加载失败，请刷新页面。");
  document.open();
  document.write(html);
  document.close();
}

async function preview() {
  // The preview response contains only the renderer, never the owner's editor.
  const html = publicTree || (await request("preview")).html;
  const actions = el("actions").content;
  const checkout = el("checkout").innerHTML;
  showTree(html.replace('<dialog id="guide">', () => checkout + '<dialog id="guide">'));
  el("gesture").before(actions);
  const dialog = el("unlock");
  const form = el("redeem");
  const button = form.querySelector("button");
  const statusLine = el("feedback");
  let intent;
  async function open(action) {
    if (button.disabled) return;
    intent = action;
    el("unlock-title").textContent = action === "connect" ? "联动圣诞邮局" : "挂上我的照片";
    dialog.showModal();
    if (el("buy").hasAttribute("href")) return;
    try {
      const { url, priceFen } = await request("store");
      if (url && priceFen === 199) {
        el("buy").href = url;
        el("label").textContent = "去爱发电购买兑换码 ↗";
      } else el("label").textContent = openingText();
    } catch { el("label").textContent = "暂时无法查询商品"; }
  }
  el("connect").onclick = () => open("connect");
  el("upload").onclick = () => open("upload");
  dialog.addEventListener("cancel", event => { if (button.disabled) event.preventDefault(); });
  form.onsubmit = async e => {
    e.preventDefault();
    if (button.disabled) return;
    const value = el("code").value.trim();
    const matches = value.match(/[A-HJ-NP-Z2-9]{4}(?:-[A-HJ-NP-Z2-9]{4}){4}/gi) || [];
    if (matches.length > 1) {
      statusLine.textContent = "一次只能兑换一个码。";
      return;
    }
    const code = matches[0] || value;
    button.disabled = true;
    dialog.querySelector(".close").disabled = true;
    statusLine.textContent = "正在为你点亮圣诞树…";
    try {
      const access = deviceKey();
      await request("redeem", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, access }) });
      // Reload to stop preview animation, audio and camera before starting the editor.
      try { sessionStorage.setItem("branches.wish.intent", intent); } catch {}
      location.reload();
    } catch (error) {
      statusLine.textContent = error.message;
      button.disabled = false;
      dialog.querySelector(".close").disabled = false;
    }
  };
}

function failed(message) {
  el("gift-message").textContent = message;
  el("retry").hidden = false;
  el("retry").onclick = () => location.reload();
}
async function init() {
  const access = saved();
  try {
    if (access && await enter(access)) return;
    await preview();
  } catch (error) {
    failed(error.message);
  }
}

// An invitation never reads the buyer's browser credentials, even on the sender's device.
function unpackCard(data) {
  const { title, wish, theme, photos } = data;
  if (typeof title !== "string" || title.length > 28 || typeof wish !== "string" || wish.length > 36 ||
      ![0,1,2].includes(theme) || !Array.isArray(photos) || photos.length > 12 ||
      !photos.every(p => typeof p === "string" && /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(p))) {
    throw new Error("贺卡内容不完整，请联系分享人。");
  }
  return { title, wish, theme, photos };
}
async function openGift(id) {
  try {
    const secret = location.hash.slice(1);
    if (!/^[a-f0-9]{64}$/.test(id) || !/^[a-f0-9]{64}$/.test(secret)) throw new Error("请复制完整的贺卡链接，包括 # 后的内容。");
    const { html, iv, box } = await request("open-card", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({id,version:query.get("v"),renderer:publicTree?"inline-v1":undefined})
    });
    const unhex = s => Uint8Array.from(s.match(/../g), pair => parseInt(pair,16));
    const key = await crypto.subtle.importKey("raw", unhex(secret), "AES-GCM", false, ["decrypt"]);
    const raw = atob(box);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:unhex(iv)}, key, bytes);
    const card = unpackCard(JSON.parse(new TextDecoder().decode(plain)));
    const json = JSON.stringify(card).replaceAll("<","\\u003c");
    showTree((publicTree || html).replace('id="packed" type="application/json">null', () => 'id="packed" type="application/json">' + json));
  } catch (error) {
    failed(error.name === "Error" ? error.message : "贺卡链接已更新或不完整，请向分享人索取新链接。");
  }
}
// An older cached shell might not have a bundled renderer yet.
const publicTree = JSON.parse(el("public-tree")?.textContent || "null");
const query = new URLSearchParams(location.search);
if (query.has("gift")) openGift(query.get("gift"));
else init();
