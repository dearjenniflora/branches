import { api, keyPattern } from "../client.js?v=11";

const $ = selector => document.querySelector(selector);
const tabs = [...document.querySelectorAll("[data-kind]")];
const clock = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});
const date = value => value ? new Date(Date.parse(value) + 28800000).toISOString().slice(0, 16).replace("T", " ") : "—";
const number = value => value == null ? "—" : value.toLocaleString("zh-CN");
const rate = row => row.guests ? (row.senders * 100 / row.guests).toFixed(1) + "%" : "—";
const format = row => row.photo_only ? (row.has_photo ? "照片" : "照片已删除") : row.has_photo ? "文字和照片" : "文字";
const columns = {
  trees: [
    ["树名", r => r.name], ["编号", r => r.code], ["头像", r => r.avatar_type], ["收到祝福", r => r.received],
    ["种树时间", r => date(r.created_at)], ["最近收信", r => date(r.latest)]
  ],
  messages: [
    ["收件树", r => r.name], ["编号", r => r.code], ["内容类型", format],
    ["字数", r => r.characters], ["送出时间", r => date(r.created_at)], ["回执号", r => r.receipt]
  ],
  daily: [
    ["日期", r => r.day], ["访客人数", r => r.visitors], ["访问次数", r => r.visits],
    ["参与人数", r => r.users], ["新增树", r => r.trees], ["祝福", r => r.messages],
    ["海报生成", r => r.posters], ["二维码链接访客", r => r.qr], ["表单访客", r => r.guests],
    ["送出人数", r => r.senders], ["送出率", rate], ["站内付费人数", r => r.paid_users],
    ["站内收入", r => "¥" + (r.revenue_fen / 100).toFixed(2)], ["付费转化率", r => (100 * r.conversion).toFixed(2) + "%"]
  ]
};
let key, report, kind = "trees", query = "", offset = 0;
const size = 30;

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
  metrics("#main-metrics", [["访客人数", t.visitors], ["访问次数", t.visits], ["新增圣诞树", t.trees], ["收到祝福", t.messages]]);
  metrics("#extra", [["参与人数", t.users], ["海报生成", t.posters], ["二维码链接访客", t.qr], ["祝福送出率", rate(t)]]);
  $("#time").textContent = clock.format(new Date()) + " 更新";
  $("#since").textContent = firstDay ? " · 访客统计始于 " + firstDay : "";
  $("#coverage").textContent = firstDay
    ? "访客、海报及表单统计从 " + firstDay + " 开始，首日仅含启用后的记录。"
    : "访客、海报及表单统计尚无记录，缺失值以横线表示。";
}

async function records(at) {
  const params = new URLSearchParams({ days: $("#days").value, q: query, offset: at });
  return api("admin/" + kind + "?" + params, { key });
}

async function display() {
  const daily = kind === "daily";
  const { rows, more } = daily ? { rows: report.daily.slice(offset, offset + size), more: report.daily.length > offset + size } : await records(offset);
  const fields = columns[kind];
  $("#records").classList.toggle("daily", daily);
  $("#search").hidden = daily;
  $("#hint").textContent = daily ? "仅列有活动的日期，横向滑动查看更多指标" :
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
      if (label === "收到祝福" && item.received) {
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
  key = report = undefined;
  $("#dashboard").hidden = $("#logout").hidden = true;
  $("#login").hidden = false;
  $("#login").reset();
  $("tbody").replaceChildren();
  $("#main-metrics").replaceChildren();
  $("#extra").replaceChildren();
  $("#term").value = query = "";
  kind = "trees";
}

async function run(action) {
  const controls = document.querySelectorAll("button:not(#logout),input,select");
  controls.forEach(el => el.disabled = true);
  $("#login-error").textContent = "";
  $("#status").textContent = "正在读取…";
  try {
    await action();
    $("#status").textContent = "";
  } catch (error) {
    if (error.status === 401 || !$("#login").hidden) logout();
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
  $("#logout").hidden = $("#dashboard").hidden = false;
  await display();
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
  run(async () => {
    key = $("#key").value.trim();
    if (!keyPattern.test(key)) throw new Error("请检查管理密钥格式。");
    await refresh();
  });
};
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
  const fields = columns[kind];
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
  const blob = kind === "daily"
    ? await api("admin/stats.csv?days=" + $("#days").value, { key, csv: true })
    : await exportRecords();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "圣诞邮局-" + $('[aria-pressed="true"]').textContent + "-" + $("#days").selectedOptions[0].text + ".csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
});
