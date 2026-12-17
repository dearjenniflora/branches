import {recordBox} from "./record.js";
const topics=["吃饭这件事","校园秘密基地","生存小智慧","学习情报","宿舍生活","校园交通","兴趣与社交","毕业之前","情绪避难所","只有老生才知道"];
const places=["操场","图书馆","宿舍区","湖畔绿地","校门周边","食堂","教学楼","其他地点"];
const source="https://www.moe.gov.cn/jyb_xxgk/s5743/s5744/202606/t20260618_1441074.html";
const $=s=>document.querySelector(s);
const call=reserveClient.call;
const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const date=t=>new Date(t).toLocaleDateString("zh-CN");
const pick=(name,options,selected,initial="",indexed=false)=>`<select name="${name}" aria-label="${initial||name}">${initial?`<option value="">${initial}</option>`:""}${options.map((opt,i)=>{
  const v=indexed?i:opt;
  return `<option value="${esc(v)}" ${String(v)===String(selected)?"selected":""}>${esc(opt)}</option>`;
}).join("")}</select>`;
const tag=(l,sep=" · ")=>[l.campus,l.place||places[l.area],l.department,l.school_year?l.school_year+" 级":"",l.role].filter(Boolean).map(esc).join(sep);
const counter=l=>l.kind==="ask"?l.replies+" 条回答":[l.fresh?l.fresh+" 人验证有效":"",l.stale?l.stale+" 人说已过时":"",l.replies?l.replies+" 条补充":""].filter(Boolean).join(" · ");
const cards=items=>items.map(l=>`<a class="campCard" href="#l/${l.id}">
  <div class="meta">${l.kind==="ask"?"求经验":l.parent?"补充与回答":"经验"} · ${topics[l.category]}${l.mime?"　▶ 录音":""}<time>${date(l.created)}</time></div>
  <h3>${esc(l.recipient)}</h3>${l.excerpt?`<p>${esc(l.excerpt)}</p>`:""}
  <small>${tag(l)} · ${esc(l.signature)}</small>${counter(l)?`<small class="${l.stale?"warn":""}">${counter(l)}</small>`:""}</a>`).join("");
let search="",prevSchool="",filter={},position=0;
const defaults=()=>({kind:"",area:-1,category:-1,campus:"",department:"",q:""});
const homeLink=gid=>`<a href="#school/${gid}" class="text">← 回到校园</a>`;
function recent(){
  try{return JSON.parse(localStorage.getItem("branches.campus.last")||"null")}catch{return null}
}
function store(school){
  try{localStorage.setItem("branches.campus.last",JSON.stringify({id:school.id,title:school.title}))}catch{}
}
const samples=["学校周边有什么好吃的？","哪里适合一个人练歌？","哪栋楼的洗手间最干净？"];
async function directory(ctx){
  const {sheet,bind,alive,submit}=ctx;
  const last=recent();
  sheet("校园保留地","CAMPUS RESERVE",`<div class="directory">
    <p class="center">有些事，学校不会写进入学手册。<br>但你知道。</p>
    <img src="campus.webp" class="campCover" alt="秋日校园，操场、图书馆与食堂">
    <form class="schoolSearch"><input name="q" value="${esc(search)}" maxlength="60" type="search" aria-label="学校名称" placeholder="输入校名、城市或常用简称"><button class="btn primary">找学校</button></form>
    <div id="schoolResults" aria-live="polite"></div>
    <div id="schoolStart">${last&&/^[a-f0-9]{32}$/.test(last.id)?`<div class="lastSchool"><a class="text" href="#school/${last.id}">回到${esc(last.title)} →</a><button class="sub" id="forget">清除足迹</button></div>`:""}
    <div class="askExamples"><small>在学校里，可以问问大家</small>${samples.map(s=>`<p>${s}</p>`).join("")}</div>
    <div class="row"><button id="allSchools" class="text">浏览学校名录</button><button id="campusPoster" class="text">保存校园邀请海报 ↗</button></div></div>
    <p class="sub center end">高校名录来自<a href="${source}" target="_blank" rel="noopener">教育部 · 2026 年 6 月</a><br>名录外的学校可搜索全称后补录。校园内容由同学分享。</p>
    <div class="center end"><a class="text" href="#new">创建普通主题保留地</a></div></div>`);
  const output=$("#schoolResults"),input=$("[name=q]"),start=$("#schoolStart");
  let seq=0,timer;
  async function lookup(offset=0,all=false){
    const token=++seq;
    clearTimeout(timer);
    search=input.value.trim();
    start.hidden=!!search||all;
    output.innerHTML="";
    if(!start.hidden)return;
    output.innerHTML='<small>正在找学校…</small>';
    let data;
    try{data=await call("schools",{q:search,offset})}catch(err){if(token===seq)output.innerHTML=`<p class="center">${esc(err.message)}</p>`;return}
    if(!alive()||seq!==token)return;
    const {schools,more}=data;
    const canAdd=search.length>=4&&!schools.length&&!offset;
    output.innerHTML=schools.map(s=>`<a class="schoolLine" href="#school/${s.id}"><span>${esc(s.title)}<small>${esc(s.region)}${s.total?" · "+s.total+" 片叶子":""}</small></span><b>↗</b></a>`).join("")+
      (schools.length?"":'<p class="center end">还没找到，请确认学校全称。</p>')+
      (canAdd?`<div class="row end"><button class="btn" id="addSchool">补录「${esc(search)}」</button></div>`:"")+
      (offset||more?`<div class="row end">${offset?'<button id="older" class="text">上一页</button>':""}${more?'<button id="newer" class="text">下一页</button>':""}</div>`:"");
    bind($("#older"),()=>lookup(offset-12,true));
    bind($("#newer"),()=>lookup(offset+12,true));
    bind($("#addSchool"),async()=>{
      const q=search;
      if(!confirm("为「"+q+"」补录全校共用的公开入口？请用完整校名，不含校区、班级或个人信息。"))return;
      const result=await call("registerSchool",{q});
      if(alive())location.hash="school/"+result.id;
    });
  }
  input.oninput=e=>{
    seq++;clearTimeout(timer);
    if(!e.isComposing)timer=setTimeout(()=>lookup(),320);
  };
  submit(()=>lookup(0,true));
  bind($("#allSchools"),()=>lookup(0,true));
  bind($("#campusPoster"),async()=>{
    const {poster}=await import("./poster.js");
    if(alive())await poster({title:"校园保留地"});
  });
  bind($("#forget"),()=>{localStorage.removeItem("branches.campus.last");$(".lastSchool").remove()});
  if(search)await lookup();
}
function map(counts){
  const n=i=>counts.find(c=>c.area===i)?.n||0;
  const marker=(p,i)=>`<button data-area="${i}" aria-pressed="${filter.area===i}" class="mapPin"><span>${p}${n(i)?` <b>${n(i)}</b>`:""}</span></button>`;
  return `<div class="mapSheet"><div class="campMap">${places.slice(0,6).map(marker).join("")}</div><div class="mapFoot">${marker(places[6],6)}${marker(places[7],7)}<small>地点示意图 · 点选筛选</small></div></div>`;
}
async function school(ctx,gid){
  const {sheet,bind,share,alive,toast,icon}=ctx;
  if(prevSchool!==gid){filter=defaults();position=0;prevSchool=gid}
  let seq=0;
  async function refresh(offset=0,focus=""){
    const token=++seq;
    const result=await call("school",{grove:gid,...filter,offset});
    if(!alive()||token!==seq)return;
    const {school:s,counts,items,campuses,departments,more}=result;
    position=offset;
    store(s);
    const total=counts.reduce((sum,c)=>sum+c.n,0);
    const tags=[places[filter.area],topics[filter.category],filter.campus,filter.department,filter.q].filter(Boolean);
    sheet(s.title,"校园保留地　/　CAMPUS",`<div class="school">
      <div class="schoolSwitch"><a href="#campus" class="text">换学校</a><small>${esc(s.region)} · ${total} 片叶子</small><button id="schoolShare" class="text">邀请校友 ↗</button></div>
      <div class="campLayout"><div>
        ${map(counts)}
        <div class="row campActions"><a href="#post/${gid}" class="btn primary">${icon("pen")}留一份经验</a><a href="#ask/${gid}" class="btn">求一份经验</a></div>
        <button class="posterLink" id="poster">毕业之前，给学校留一片叶子 <b>制作邀请海报 ↗</b></button>
      </div><div class="feed" id="feed">
        <div class="tabs">${[["","全部"],["story","校园经验"],["ask","求经验"]].map(([k,label])=>`<button data-kind="${k}" class="${filter.kind===k?"active":""}">${label}</button>`).join("")}</div>
        <form class="schoolSearch"><input name="q" aria-label="搜索校内经验" type="search" maxlength="48" placeholder="练歌、洗手间、校门口的面馆…" value="${esc(filter.q)}"><button class="btn">搜索</button></form>
        <div class="selects">${pick("category",topics,filter.category,"全部主题",true)}${pick("campus",campuses,filter.campus,"全部校区")}${pick("department",departments,filter.department,"全部学院")}</div>
        ${tags.length?`<div class="resultsTitle"><small>${esc(tags.join(" · "))}</small><button class="text" id="clear">清除 ×</button></div>`:""}
        ${items.length?cards(items):`<div class="prompts"><h3>${tags.length?"暂时没有匹配的叶子":filter.kind==="ask"?"有什么想问学长学姐的？":"第一片叶子，等你来留"}</h3>
          <small>点一句，把它挂到求经验区</small>${samples.map((s,i)=>`<a href="#ask/${gid}/${i}">${s} <span>＋</span></a>`).join("")}</div>`}
        <div class="row end">${offset?'<button class="text" id="prev">上一页</button>':""}${more?'<button class="text" id="next">下一页</button>':""}</div>
      </div></div>
      <p class="sub center end">校友自发分享 · 内容会随时间变化　<button id="report" class="text">举报学校信息</button></p></div>`,true);
    if(focus&&matchMedia("(max-width:800px)").matches)$("#feed").scrollIntoView({block:"start"});
    const query=$("[name=q]");
    const change=updates=>{Object.assign(filter,{q:query.value.trim()},updates);return refresh(0,"feed")};
    for(const el of document.querySelectorAll("[data-area]"))bind(el,()=>change({area:filter.area===+el.dataset.area?-1:+el.dataset.area}));
    for(const el of document.querySelectorAll("[data-kind]"))bind(el,()=>change({kind:el.dataset.kind}));
    for(const el of document.querySelectorAll(".selects select"))bind(el,()=>change({[el.name]:el.name==="category"?(el.value===""?-1:+el.value):el.value}),"change");
    ctx.submit(()=>change({}));
    bind($("#prev"),()=>refresh(offset-12,"feed"));bind($("#next"),()=>refresh(offset+12,"feed"));
    bind($("#clear"),()=>change(defaults()));
    bind($("#schoolShare"),()=>share("#school/"+gid,s.title+" · 校园保留地"));
    bind($("#poster"),async()=>{
      const {poster}=await import("./poster.js");
      if(alive())await poster(s,toast);
    });
    bind($("#report"),async()=>{
      if(confirm("向枝间举报这条学校信息？")){await call("flagGrove",{grove:gid});toast("举报已记录。")}
    });
  }
  await refresh(position);
}
async function post(ctx,view,id,arg){
  const {sheet,alive,toast,submit,identity}=ctx;
  const ask=view==="ask";
  let s,parent,prev;
  if(view==="answer"){
    const r=await call("read",{id});
    if(!r.campus)throw Error("请从校园原帖进入。");
    s=r.grove;parent=r.item;prev=r.campus;
  }else s=(await call("school",{grove:id})).school;
  if(!alive())return;
  const initial=prevSchool===s.id?filter:defaults();
  const example=ask&&["0","1","2"].includes(arg)?+arg:-1;
  const category=parent?.category??(example>=0?[0,1,2][example]:initial.category);
  const area=prev?.area??(initial.area>=0?initial.area:example>=0?[4,0,7][example]:7);
  const action=ask?"求一份经验":parent?(prev.kind==="ask"?"我来回答":"我来补充"):"留一份经验";
  sheet(action,"校园保留地",`<form class="campForm">
    <p class="center"><a href="#school/${s.id}" class="text">${esc(s.title)} ↗</a></p>
    ${parent?`<p class="quote">${esc(parent.recipient)}</p>`:""}
    <label>${ask?"想问学长学姐什么？":"给这片叶子起个标题"}<input required name="recipient" maxlength="48" value="${esc(samples[example])}" placeholder="${ask?samples[1]:"图书馆里看晚霞的好位置"}"></label>
    <div class="pair"><label>主题${pick("category",topics,category<0?0:category,"",true)}</label>
    <label>地图位置${pick("area",places,area,"",true)}</label></div>
    <div class="pair"><label>校区（选填）<input name="campus" maxlength="24" value="${esc(prev?.campus||initial.campus)}" placeholder="如 东校区"></label>
    <label>具体地点（选填）<input name="place" maxlength="36" value="${esc(prev?.place)}" placeholder="如 图书馆西侧"></label></div>
    <label>${ask?"补充说明（选填）":"文字和录音至少留一种"}<textarea name="story" rows="4" maxlength="2400" placeholder="${ask?"你已经试过哪些地方？":"什么时候去的？有什么只有去过才知道的细节？"}"></textarea></label>
    <div class="record"></div>
    <details><summary>时间印记 · 自愿公开</summary>
      <div class="pair"><label>入学年份<input name="year" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="如 2022"></label><label>身份${pick("role",["在校生","毕业生","新生","教职工"],"","不标注")}</label></div>
      <label>学院<input name="department" maxlength="24" placeholder="选填"></label></details>
    <label>署名<input name="signature" maxlength="24" placeholder="留空即匿名"></label>
    <p class="sub">本校页面对所有人公开。请只写公共地点，不要留下学号、联系方式、宿舍门牌或个人行踪。声音和时间印记可能透露身份。</p>
    <p class="sub">${identity()}</p>
    <div class="row">${homeLink(s.id)}<button class="btn primary">${ask?"挂上问题":"公开发布"}</button></div>
  </form>`);
  const tape=recordBox($(".record"),toast);ctx.dispose(tape.dispose);
  submit(async data=>{
    const audio=await tape.value();
    if(!ask&&!audio&&!data.story.trim())throw Error("请留一段文字或录音。");
    const res=await call("write",{...data,...audio,kind:ask?"ask":"story",area:+data.area,category:+data.category,grove:s.id,parent:parent?.id});
    if(!alive())return;
    filter=defaults();position=0;
    location.hash="l/"+res.id;toast(ask?"问题已挂好，收到回答会通知你。":"你的叶子已留在校园。");
  });
}
export async function openCampus(ctx,view,id,arg){
  if(view==="campus")return directory(ctx);
  if(view==="school")return school(ctx,id);
  return post(ctx,view,id,arg);
}
export function campusDetail(r,ctx){
  const {item:l,campus:c,mine,grove:g}=r;
  const ask=c.kind==="ask";
  const checkHTML=f=>`<div class="votes">
    ${[["yes","亲测有效",f.fresh],["no","已经过时",f.stale],["thanks","谢谢前辈",f.grateful]].map(([vote,label,n])=>`<button class="chip" data-vote="${vote}" aria-pressed="${vote==="thanks"?!!f.thanked:f.verdict===vote}" ${mine?"disabled":""}>${label} ${n}</button>`).join("")}
    <small>${f.lastCheck?"最近一次验证 · "+date(f.lastCheck):"还没有人验证过这条经验"}${mine?"":" · 再点可撤销"}</small></div>`;
  const html=`<div class="campThread">
    ${!ask?'<div id="checks">'+checkHTML(c.checks)+'</div>':""}
    <div class="row end"><a class="btn primary" href="#answer/${l.id}">${ask?"我来回答":"我来补充"}</a>${homeLink(g.id)}</div>
    <div id="replies">${cards(c.replies)}</div><div class="center"><button class="text" id="moreReplies" ${c.more?"":"hidden"}>更多回应 ↓</button></div>
    </div>`;
  function wire(){
    if(!ask&&!mine){
      const checks=$("#checks");
      ctx.bind(checks,async e=>{
        const vote=e.target.closest("[data-vote]")?.dataset.vote;
        if(!vote)return;
        await call("check",{id:l.id,vote});
        const result=await call("read",{id:l.id});
        if(checks.isConnected)checks.innerHTML=checkHTML(result.campus.checks);
      });
    }
    let start=12;
    const more=$("#moreReplies"),replies=$("#replies");
    ctx.bind(more,async()=>{
      const result=await call("read",{id:l.id,offset:start});
      replies.insertAdjacentHTML("beforeend",cards(result.campus.replies));start+=12;more.hidden=!result.campus.more;
    });
  }
  return {title:l.recipient,caption:(ask?"求经验":topics[l.category])+" · "+date(l.created),html,wire,
    source:`<div class="center sub"><a href="#school/${g.id}">${esc(g.title)} ↗</a> · ${ask?topics[l.category]:"校园经验"}<br>${tag(c)}</div>
    ${c.parent?`<a class="quote" href="#l/${c.parent.id}">原帖　${esc(c.parent.recipient)} ↗</a>`:""}`};
}
