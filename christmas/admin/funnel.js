import { api } from "../client.js?v=16";

const $ = id => document.getElementById(id);
const num = n => n.toLocaleString("zh-CN");
const rate = (n,d) => d ? (100*n/d).toFixed(1).replace(/\.0$/,"")+"%" : "—";
const localTime = iso => new Date(Date.parse(iso)+28800000).toISOString().slice(0,16).replace("T"," ");

function add(node,tag,text,cls) {
  const child = document.createElement(tag);
  child.textContent = text;
  if (cls) child.className = cls;
  node.append(child);
  return child;
}
function measure(steps) {
  return steps.map(({label,count},i)=>{
    const previous = steps[i-1]?.count;
    const lost = i ? previous-count : null;
    return {label,count,lost,conversion:rate(count,previous),drop:rate(lost,previous),overall:rate(count,steps[0].count)};
  });
}
let report, version=0;
const select = $("funnel-path");

function render() {
  if (!report) return;
  const path=report.paths.find(p=>p.id===select.value) || report.paths[0];
  const rows=measure(path.steps);
  const total=rows[0].count, last=rows.at(-1);
  const body=$("funnel-chart");
  body.replaceChildren();
  const peak = Math.max(...rows.map(r=>r.lost||0));
  const index = rows.findIndex(r=>r.lost===peak);
  $("funnel-rate").textContent=total ? num(last.count)+" / "+num(total)+" 人走到最后一步　·　"+last.overall : "所选时段内暂无这条路径的记录";
  $("funnel-note").textContent=!total ? "等有人进入后，这里会显示每一步的人数和流失率。" :
    peak ? "流失最多　"+rows[index-1].label+" → "+rows[index].label+"，"+num(peak)+" 人未继续（"+rows[index].drop+"）"+
      (rows.filter(r=>r.lost===peak).length>1?"，另有并列环节。":"。") : "目前所有进入者都走到了最后一步。";
  if(total) {
    const head=add(body,"div","","step labels");
    for (const label of ["环节","人数","上步转化","流失人数","流失率"]) add(head,"span",label);
    for (const [i,r] of rows.entries()) {
      const row=add(body,"div","","step"+(peak && r.lost===peak?" peak":""));
      const label=add(row,"div",r.label);
      const meter=add(label,"progress","");
      meter.max=total;
      meter.value=r.count;
      meter.setAttribute("aria-label",r.label+"，占入口人数 "+r.overall);
      add(row,"b",num(r.count));
      add(row,"span",r.conversion);
      add(row,"span",i?num(r.lost):"—");
      add(row,"span",r.drop);
    }
  }
  const actions=$("funnel-actions");
  actions.replaceChildren();
  if(total) for (const a of path.actions) {
    const item=add(actions,"span",a.label+" ");
    add(item,"b",num(a.count));
  }
  $("funnel-warning").textContent=({
    qr:"按带二维码标记的邀请链接统计，包含长按识别和转发。无法确认实际扫码动作。送出后点击种树并在同一标签页 30 分钟内创建成功，另计为点击后成功种树。",
    link:"包含未带二维码标记的邀请链接。同一人也可能打开过二维码链接。",
    plant:"仅跟踪从种树表单新建的树。老树再次分享请看海报分享和链接邀请。",
    poster:"系统返回成功和手动确认可能重叠。网页无法核实长按保存或朋友圈发布。",
    copy:"复制成功不代表已发给朋友，手动复制结果无法确认。",
    read:"祝福册和导出可从其他入口打开，单独计数。文件生成不代表已保存。",
    album:"文件生成不代表已保存。点去购买不代表已付款，已解锁的树可直接导出。",
    join:"仅统计分享后看到注册邀请的访客。通过其他入口注册或登录不计入。",
    wechat:"网页只能记录二维码展示和保存点击，无法核实加好友、付款或长按识别。",
    group:"网页只能记录群码展示和保存点击，无法核实进群或长按识别。"
  })[path.id];
}

export function resetFunnel() {
  version++;
  report=undefined;
  $("funnel-content").hidden=true;
  $("funnel-history").textContent="";
  $("funnel-chart").replaceChildren();
  $("funnel-actions").replaceChildren();
  $("funnel").hidden=true;
}

export async function loadFunnel(key,days) {
  const ticket=++version;
  report=undefined;
  $("funnel").hidden=false;
  $("funnel-content").hidden=true;
  $("funnel-history").textContent="正在读取转化数据…";
  try {
    const data=await api("admin/funnel?days="+days,{key});
    if (ticket!==version) return;
    report=data;
    const previous=select.value;
    select.replaceChildren(...data.paths.map(p=>new Option(p.title+" · "+num(p.steps[0].count)+" 人",p.id)));
    if(data.paths.some(p=>p.id===previous)) select.value=previous;
    const {visitors,opens,complete}=data.history;
    $("funnel-history").textContent="二维码留言页成功加载（含旧记录）　"+num(visitors)+" 人 · "+
      (complete===0 ? (opens?"至少 "+num(opens)+" 次":"次数未完整记录") : num(opens)+" 次");
    $("funnel-since").textContent="漏斗从 "+localTime(data.started)+"（北京时间）开始。上方成功加载人数沿用访客记录，历史缺失步骤不补算。";
    $("funnel-content").hidden=false;
    render();
  } catch (error) {
    if (ticket!==version) return;
    $("funnel-history").textContent="漏斗暂时无法加载，请刷新重试。";
    if (error.status===401) throw error;
  }
}

select.onchange=render;
$("funnel-csv").onclick=()=>{
  if (!report) return;
  const range=$("days").selectedOptions[0].text;
  const rows=[["统计范围","路径","类别","环节","人数","上步转化","流失人数","流失率","占入口人数","漏斗启用时间（北京时间）"]];
  for (const path of report.paths) {
    const since=localTime(report.started);
    for (const r of measure(path.steps)) rows.push([range,path.title,"漏斗",r.label,r.count,r.conversion,r.lost,r.drop,r.overall,since]);
    for (const a of path.actions) rows.push([range,path.title,"独立动作",a.label,a.count,"","","","",since]);
  }
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob(["\uFEFF",rows.map(r=>r.join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  link.download="圣诞邮局"+document.querySelector("header small").textContent+"-转化漏斗-"+range+".csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),1500);
};
