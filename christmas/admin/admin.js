import { loadFunnel, resetFunnel } from "./funnel.js?v=1";
import { visitorColumns, visitorExport, visitorCell, clearVisitor } from "./visitors.js?v=1";
import { api, keyPattern } from "../client.js?v=14";

const $ = selector => document.querySelector(selector);
const tabs = [...document.querySelectorAll("[data-kind]")];
const clock = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});
const date = value => value ? new Date(Date.parse(value) + 28800000).toISOString().slice(0, 16).replace("T", " ") : "—";
const number = value => value == null ? "—" : value.toLocaleString("zh-CN");
const rate = row => row.guests ? (row.senders * 100 / row.guests).toFixed(1) + "%" : "—";
const format = row => row.has_voice ? (row.has_photo ? "含语音和照片" : "含语音") : row.photo_only ? (row.has_photo ? "照片" : "照片已删除") : row.has_photo ? "文字和照片" : "文字";
const columns = {
  visitors: visitorColumns,
  accounts: [
    ["朋友编号", r => r.friend], ["注册邮箱", r => r.masked || (r.legacy ? "旧用户名账号" : "下次登录后补记")],
    ["注册时间", r => date(r.created_at)], ["绑定的树", r => r.trees || "未绑定"]
  ],
  support: [
    ["来信时间", r => date(r.created_at)], ["类别", r => r.kind === "help" ? "联系局长" : "意见与建议"],
    ["来信内容", r => r.body], ["回信邮箱", r => r.email || "未填写"]
  ],
  trees: [
    ["树名", r => r.name], ["编号", r => r.code], ["头像", r => r.avatar_type], ["收到祝福", r => r.received],
    ["种树时间", r => date(r.created_at)], ["最近收信", r => date(r.latest)]
  ],
  messages: [
    ["收件树", r => r.name], ["编号", r => r.code], ["内容类型", format],
    ["字数", r => r.characters], ["送出时间", r => date(r.created_at)], ["回执号", r => r.receipt]
  ],
  daily: [
    ["日期", r => r.day], ["浏览器访客", r => r.visitors], ["访问次数", r => r.visits],
    ["参与人数", r => r.users], ["新增树", r => r.trees], ["祝福", r => r.messages],
    ["海报生成", r => r.posters], ["二维码链接访客", r => r.qr], ["表单访客", r => r.guests],
    ["送出人数", r => r.senders], ["送出率", rate], ["站内付费人数", r => r.paid_users],
    ["站内收入", r => "¥" + (r.revenue_fen / 100).toFixed(2)], ["付费转化率", r => (100 * r.conversion).toFixed(2) + "%"]
  ]
};
let key, report, kind = "visitors", query = "", offset = 0;
const size = 30;

// Site-specific salt for the single postal administrator, independent of wish-tree.
async function derive(password) {
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2", hash: "SHA-256", iterations: 600000,
    salt: encoder.encode("postal-admin:9af1a7ce-b5db-4b1d-b195-1483554defc4")
  }, material, 256);
  return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function savePassword(action, credential, password, confirmation) {
  if (password !== confirmation) throw new Error("两次输入的密码不一致。");
  if (!password.trim() || [...password].length < 12 || [...password].length > 128) {
    throw new Error("请使用 12 至 128 个字符，不能全为空格。");
  }
  const nextKey = await derive(password);
  await api("admin/password", { key: credential, body: { action, nextKey } });
  key = nextKey;
}

function loginMode(configured) {
  $("#setup").hidden = $("#reload").hidden = configured;
  $("#signin").hidden = !configured;
  $("#key").disabled = !configured;
  for (const field of $("#setup").querySelectorAll("input")) field.disabled = configured;
  $("#login h1").textContent = configured ? "运营后台" : "设置管理密码";
  $("#login button").textContent = configured ? "进入后台" : "设置密码并登录";
  $("#login button").disabled = false;
}

async function prepareLogin() {
  try {
    const { configured } = await api("admin/password");
    loginMode(configured);
  } catch (error) {
    $("#login-error").textContent = error.message;
    $("#login button").textContent = "重新连接";
    $("#login button").disabled = false;
  }
}

function metrics(target, entries) {
  $(target).replaceChildren(...entries.map(([label, value]) => {
    const group = document.createElement("div");
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = number(value);
    group.append(dt, dd);
    return group;
  }));
}

function summary({ total: t, firstDay }) {
  metrics("#main-metrics", [["浏览器访客", t.visitors], ["访问次数", t.visits], ["新增圣诞树", t.trees], ["收到祝福", t.messages]]);
  metrics("#extra", [["参与人数", t.users], ["海报生成", t.posters], ["二维码链接访客", t.qr], ["祝福送出率", rate(t)]]);
  $("#time").textContent = clock.format(new Date()) + " 更新";
  $("#since").textContent = firstDay ? " · 访客统计始于 " + firstDay : "";
  $("#coverage").textContent = firstDay
    ? "访客、海报及表单统计从 " + firstDay + " 开始，首日仅含启用后的记录。"
    : "访客、海报及表单统计尚无记录，缺失值以横线表示。";
}

async function records(at) {
  const params = new URLSearchParams({ days: $("#days").value, q: query, offset: at });
  if (kind === "visitors") {
    params.set("filter", $("#visitor-filter").value);
    params.set("q", query.replace(/^V-([a-f0-9]{12})$/i,"$1"));
  }
  return api("admin/" + kind + "?" + params, { key });
}

let conceal;
document.addEventListener("visibilitychange", () => { if (document.hidden) conceal?.(); });
window.addEventListener("pagehide", () => conceal?.());

function emailCell(cell, item) {
  const button = document.createElement("button");
  button.className = "email";
  let timer;
  function hide() {
    clearTimeout(timer);
    button.textContent = item.masked;
    button.setAttribute("aria-expanded", "false");
    if (conceal === hide) conceal = undefined;
  }
  hide();
  button.onclick = () => {
    if (conceal === hide) return hide();
    conceal?.();
    conceal = hide;
    run(async () => {
      const session = key;
      try {
        const { email } = await api("admin/accounts?friend=" + item.friend, { key: session });
        if (session !== key || conceal !== hide || !button.isConnected || document.hidden) return hide();
        button.textContent = email;
        button.setAttribute("aria-expanded", "true");
        timer = setTimeout(hide, 15000);
      } catch (error) {
        hide();
        throw error;
      }
    });
  };
  cell.append(button);
}

async function display() {
  conceal?.();
  const accounts = kind === "accounts";
  const daily = kind === "daily";
  const { rows, more } = daily ? { rows: report.daily.slice(offset, offset + size), more: report.daily.length > offset + size } : await records(offset);
  const fields = columns[kind];
  const visitors = kind === "visitors";
  $("#records").classList.toggle("visitors", visitors);
  $("#visitor-filter").hidden = !visitors;
  $("#term").placeholder = visitors ? "种树昵称或编号" : "树名或编号";
  $("#term").setAttribute("aria-label", $("#term").placeholder);
  $("#records").classList.toggle("daily", daily);
  const inbox = kind === "support";
  $("#records").classList.toggle("support", inbox);
  $("#search").hidden = daily || inbox || accounts;
  $("#export").hidden = inbox || accounts;
  $("#hint").textContent = accounts ? "点打码邮箱查看完整地址，15 秒后自动隐藏。" : visitors ? "点昵称看每日明细。昵称取自该浏览器种过的树。早期记录仅到日期。" : inbox ? "最新来信排在前面。请使用邮箱手动回信，切勿索取密码或私人管理链接。" :
    daily ? "仅列有活动的日期，横向滑动查看更多指标" :
    kind === "messages" ? "祝福正文、署名和照片仅树主人可见" : "点击祝福数查看该树在所选时间内的记录";
  for (const tab of tabs) tab.setAttribute("aria-pressed", String(tab.dataset.kind === kind));
  $("thead").replaceChildren();
  const head = $("thead").insertRow();
  for (const [label] of fields) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = label;
    head.append(cell);
  }
  $("tbody").replaceChildren();
  for (const item of rows) {
    const row = $("tbody").insertRow();
    for (const [label, read] of fields) {
      const cell = row.insertCell();
      cell.dataset.label = label;
      if (accounts && label === "注册邮箱" && item.masked) {
        emailCell(cell, item);
      } else if (visitors && label === "种树昵称") {
        visitorCell(cell, item, () => key);
      } else if (label === "收到祝福" && item.received) {
        const link = document.createElement("button");
        link.textContent = item.received;
        link.setAttribute("aria-label", item.name + " 累计收到 " + item.received + " 份祝福");
        link.onclick = () => select("messages", "#" + item.code);
        cell.append(link);
      } else cell.textContent = number(read(item));
    }
  }
  $(".scroll").scrollLeft = 0;
  $("#empty").hidden = !!rows.length;
  $("#pages").hidden = !offset && !more;
  $("#previous").hidden = !offset;
  $("#next").hidden = !more;
  $("#page").textContent = "第 " + (offset / size + 1) + " 页";
}

function logout() {
  conceal?.();
  clearVisitor();
  resetFunnel();
  $("#visitor-filter").value = "all";
  key = report = undefined;
  $("#editor").close();
  $("#password-form").reset();
  $("#dashboard").hidden = $("#logout").hidden = $("#change").hidden = true;
  $("#login").hidden = false;
  $("#login").reset();
  $("tbody").replaceChildren();
  $("#main-metrics").replaceChildren();
  $("#extra").replaceChildren();
  $("#term").value = query = "";
  kind = "visitors";
}

async function run(action, success = "") {
  const controls = document.querySelectorAll("button:not(#logout):enabled,input:enabled,select:enabled");
  controls.forEach(el => el.disabled = true);
  $("#login-error").textContent = "";
  $("#status").textContent = "正在读取…";
  try {
    await action();
    $("#status").textContent = success;
  } catch (error) {
    if (error.status === 401) logout();
    if (!$("#login").hidden) key = undefined;
    if ($("#editor").open) {
      $("#status").textContent = "";
      $("#change-error").textContent = error.message;
      return;
    }
    $($("#login").hidden ? "#status" : "#login-error").textContent = error.message;
  } finally {
    controls.forEach(el => el.disabled = false);
  }
}

async function refresh() {
  offset = 0;
  $("#records").hidden = $("#summary").hidden = true;
  report = await api("admin/stats?days=" + $("#days").value, { key });
  summary(report);
  $("#summary").hidden = false;
  $("#login").reset();
  $("#login").hidden = true;
  $("#logout").hidden = $("#dashboard").hidden = $("#change").hidden = false;
  await Promise.all([display(),loadFunnel(key,$("#days").value)]);
  $("#records").hidden = false;
}

function select(next, term = "", at = 0) {
  run(async () => {
    const previous = { kind, query, offset };
    kind = next;
    query = term;
    offset = at;
    try { await display(); }
    catch (error) {
      ({ kind, query, offset } = previous);
      throw error;
    } finally { $("#term").value = query; }
  });
}

$("#login").onsubmit = event => {
  event.preventDefault();
  if ($("#signin").hidden && $("#setup").hidden) return location.reload();
  const setup = !$("#setup").hidden;
  let saved = false;
  run(async () => {
    if (setup) {
      const original = $("#original").value.trim();
      if (!keyPattern.test(original)) throw new Error("请检查原管理密钥格式。");
      await savePassword("setup", original, $("#initial").value, $("#confirm").value);
      saved = true;
      $("#login").reset();
    } else {
      key = await derive($("#key").value);
    }
    await refresh();
  }).finally(() => { if (saved) loginMode(true); });
};
$("#change").onclick = () => {
  $("#change-error").textContent = "";
  $("#editor").showModal();
};
$("#cancel").onclick = () => $("#editor").close();
$("#editor").onclose = () => $("#password-form").reset();
$("#password-form").onsubmit = event => {
  event.preventDefault();
  $("#change-error").textContent = "";
  run(async () => {
    if (await derive($("#current").value) !== key) throw new Error("当前密码不正确。");
    await savePassword("change", key, $("#next-password").value, $("#repeat").value);
    $("#editor").close();
  }, "密码已更新，其他页面需要重新登录。");
};
prepareLogin();
$("#visitor-close").onclick = clearVisitor;
$("#visitor-filter").onchange = () => select("visitors", $("#term").value.trim());
$("#logout").onclick = () => location.reload();
window.addEventListener("pagehide", logout);
window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
$("#days").onchange = $("#refresh").onclick = () => run(refresh);
for (const tab of tabs) tab.onclick = () => select(tab.dataset.kind);
$("#previous").onclick = () => select(kind, query, offset - size);
$("#next").onclick = () => select(kind, query, offset + size);
$("#search").onsubmit = event => {
  event.preventDefault();
  select(kind, $("#term").value.trim());
};
$("#term").oninput = () => { if (!$("#term").value && query) select(kind); };

function csvField(value) {
  const text = String(value ?? "");
  const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

async function exportRecords() {
  const fields = kind === "visitors" ? visitorExport : columns[kind];
  const lines = [fields.map(([label]) => csvField(label)).join(",")];
  for (let at = 0; ; at += size) {
    const { rows, more } = await records(at);
    for (const row of rows) lines.push(fields.map(([, read]) => csvField(read(row))).join(","));
    if (!more) break;
    $("#status").textContent = "正在导出 " + (lines.length - 1) + " 条…";
  }
  return new Blob(["\uFEFF", lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
}

$("#export").onclick = () => run(async () => {
  if (kind === "accounts") return;
  if (kind === "support") return;
  const blob = kind === "daily"
    ? await api("admin/stats.csv?days=" + $("#days").value, { key, csv: true })
    : await exportRecords();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "圣诞邮局原版-" + $('[data-kind][aria-pressed="true"]').textContent + "-" + $("#days").selectedOptions[0].text + ".csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
});
