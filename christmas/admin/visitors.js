import { api } from "../client.js?v=14";

const $ = selector => document.querySelector(selector);
const time = iso => iso ? new Date(Date.parse(iso)+28800000).toISOString().slice(0,19).replace("T"," ") : "";
const nickname = r => r.trees.map(t => t.name).join("、") || "匿名访客";
const views = r => r.complete ? r.views : r.views ? "至少 " + r.views : "未记录";
const countText = r => r.complete || r.views ? views(r)+" 次" : "次数未记录";
const last = r => time(r.last_at) || r.last_day;
const first = r => time(r.first_at) || r.first_day;
const account = t => t.friend ? "第 " + t.friend + " 位朋友" : "未绑定";
function pages(r) {
  const labels = [];
  if (r.landing_views) labels.push("种树页 ×" + r.landing_views);
  if (r.owner_views) labels.push("树主页 ×" + r.owner_views);
  if (r.guest) labels.push("留言页" + (r.guest_views ? " ×" + r.guest_views : ""));
  if (r.qr) labels.push("含二维码链接" + (r.qr_views ? " ×" + r.qr_views : ""));
  if (r.lights_views) labels.push("灯树页 ×" + r.lights_views);
  if (r.other_views) labels.push("未分类 ×" + r.other_views);
  return labels.join(" · ") || "—";
}

export const visitorColumns = [
  ["种树昵称",nickname],["最近活动",last],["活跃天数",r=>r.active_days],
  ["访问次数",views],["最近环境",r=>r.environment],["海报生成",r=>r.posters],
  ["访问页面",pages]
];
export const visitorExport = [
  ["访客编号",r=>"V-"+r.code],...visitorColumns,["范围内首次活动",first],
  ["历史记录不完整",r=>r.complete?"否":"是"],
  ["关联树编号",r=>r.trees.map(t=>t.code).join("、")],
  ["种树时间",r=>r.trees.map(t=>time(t.created)).join("、")],
  ["树绑定账号",r=>r.trees.map(account).join("、")],
  ["账号注册时间",r=>r.trees.map(t=>time(t.registered)||"—").join("、")]
];

function element(parent,tag,text) {
  const el=document.createElement(tag);
  el.textContent=text;
  parent.append(el);
  return el;
}

export function visitorCell(cell, row, getKey) {
  const open=element(cell,"button",nickname(row)+" ↗");
  open.onclick=()=>showVisitor(row,getKey);
  element(cell,"span","V-"+row.code);
}

let generation=0;
export function clearVisitor() {
  generation++;
  $("#visitor").close();
  $("#visitor-body").replaceChildren();
  $("#visitor-title").textContent="";
}

function showVisitor(row,getKey) {
  const dialog=$("#visitor"), container=$("#visitor-body");
  const ticket=++generation;
  const days=$("#days").value;
  $("#visitor-title").textContent=nickname(row);
  container.replaceChildren();
  element(container,"p","V-"+row.code+"　·　"+$("#days").selectedOptions[0].text+"　·　北京时间");
  element(container,"h3","该浏览器种过的树 · 全部时间");
  if (!row.trees.length) element(container,"p","没有匹配到种树记录，无法确认访客身份。");
  for (const tree of row.trees) {
    const item=element(container,"section","");
    element(item,"b",tree.name+"　·　"+tree.code);
    element(item,"p",time(tree.created)+" 种下");
    element(item,"p","当前绑定账号　"+account(tree)+(tree.friend?"　·　"+time(tree.registered)+" 注册":""));
  }
  element(container,"h3","所选时段内的活动");
  element(container,"p","活跃 "+row.active_days+" 天　·　访问 "+countText(row)+"　·　生成海报 "+row.posters+" 次");
  if (!row.complete) element(container,"p","含升级前记录。次数和时刻仅覆盖升级后，早期只显示可确认的日期和活动。");
  const list=element(container,"div","");
  const note=element(container,"p","");
  note.setAttribute("role","status");
  const more=element(container,"button","加载更早日期");
  let offset=0;
  async function load() {
    more.disabled=true;
    note.textContent="正在读取…";
    try {
      const query=new URLSearchParams({days,visitor:row.code,offset});
      const page=await api("admin/visitors?"+query,{key:getKey()});
      if (!dialog.open || ticket!==generation) return;
      for (const day of page.rows) {
        const block=element(list,"section","");
        const from=time(day.first_at).slice(11), to=time(day.last_at).slice(11);
        element(block,"b",day.day+(from?"　"+from+(from===to?"":" – "+to):""));
        element(block,"p","访问 "+countText(day)+"　·　海报 "+day.posters+" 次"+(day.environment?"　·　"+day.environment:""));
        if (pages(day)!=="—") element(block,"p",pages(day));
      }
      offset+=page.rows.length;
      note.textContent="";
      more.hidden=!page.more;
    } catch(error) {
      note.textContent=error.message;
      more.textContent="重试";
    } finally { more.disabled=false; }
  }
  more.onclick=load;
  dialog.showModal();
  load();
}
