import { activityLink, api, asMember, createTree, keyPattern, savedTrees, visitorId } from "./client.js?v=20";

const styles=document.createElement("link");
styles.rel="stylesheet";
styles.href=new URL("./eve.css?v=2",import.meta.url);
document.head.append(styles);
const stamp='<span class="eve-stamp" aria-hidden="true"></span>';
const $=(el,q)=>el.querySelector(q);
const endpoint=(id,friend=false)=>"trees/"+id+(friend?"/confidant":"/eve");
function bind(form,action) {
  form.onsubmit=async event=>{
    event.preventDefault();
    const button=$(form,"button[type=submit]"), error=$(form,"[role=alert]");
    if (button.disabled) return;
    const data=Object.fromEntries(new FormData(form));
    error.textContent="";
    button.disabled=true;
    try { await action(data); }
    catch(e){ error.textContent=e.message; }
    finally { button.disabled=false; }
  };
}
function field(title,name,max,placeholder,optional=false) {
  const input=max>80 ? `<textarea rows="3" name="${name}" maxlength="${max}" placeholder="${placeholder}"></textarea>`
    : `<input name="${name}" maxlength="${max}" placeholder="${placeholder}" ${optional?"":"required"}>`;
  return `<label>${title}${optional?'<span class="optional">选填</span>':""}${input}</label>`;
}
const agree=text=>`<label class="eve-agree"><input type="checkbox" required name="consent">${text}</label>`;
const submit=text=>`<p class="form-status" role="alert"></p><button class="button" type="submit">${text} ✦</button>`;

export async function enter(app,id) {
  document.title="异世界来信 · 枝间圣诞邮局";
  app.innerHTML='<section class="wrap surface postal-panel eve"></section>';
  const panel=app.firstElementChild;
  function screen(title,body) {
    panel.innerHTML=`<header>${stamp}<div><p class="eyebrow">圣诞邮局 · 隐藏邮路</p><h1>${title}</h1></div></header>${body}`;
    window.scrollTo(0,0);
  }
  const trees=savedTrees();
  const entry=trees.find(([tree])=>tree===id);
  if (!entry) {
    screen("异世界来信",`<p class="eve-verse">今年，给你写圣诞祝福的人里，<br>也有那个你一直想念的人。</p>
      <p class="muted">选好收信的树，再用兑换码登记寄件人。<br>平安夜，在朋友的祝福里翻到这封信。</p>
      <div class="postal-saved"></div>
      ${trees.length?"":`<form>${field("朋友们怎么称呼你？","name",30,"公开显示的树主人昵称")}${submit("种下圣诞树")}</form>`}
      <a class="plain" href="./?account=1">登录找回已有的树</a>
      <p class="muted">已有私人管理链接？先用它打开圣诞树，再回到这里。</p>`);
    for (const [tree,data] of trees) {
      const link=document.createElement("a");
      link.href=activityLink("eve",tree);
      link.className="button";
      link.textContent="寄到「"+data.name+"」的树上";
      $(panel,".postal-saved").append(link);
    }
    if (!trees.length) bind($(panel,"form"),async data=>{
      const link=await createTree(new Map([["name",data.name]]));
      const tree=link.searchParams.get("owner");
      if (!savedTrees().some(([k])=>k===tree)) {
        location.assign(link);
        return;
      }
      location.assign(activityLink("eve",tree));
    });
    return;
  }
  const {key,name}=entry[1];
  const call=body=>api(endpoint(id),{key,body});
  const s=await call();
  const back=`<a class="plain" href="./?owner=${id}">回到我的圣诞树</a>`;
  if (s.state==="sent") {
    screen("来信已送达",`<p class="eve-verse">有一封信跨过了很远的距离，<br>现在，它和朋友的祝福放在一起。</p>
      <a class="button" href="./?owner=${id}&book=1">翻开祝福册</a>${back}`);
    return;
  }
  if (s.state==="new") {
    if (s.closed) return screen("本班邮路已截邮",back);
    screen("登记异世界寄件人",`<p class="muted">收信人 · <strong></strong>　｜　12 月 24 日 20:00 送达</p>
      <form autocomplete="off">
      ${s.granted?"":field("邮路兑换码","code",40,s.demo?"本地体验填 EVE-DEMO":"EVE-…")}
      <div class="eve-pick">${[["dream","梦角"],["fave","我的推"],["idol","我的担"]].map(([v,t],i)=>
        `<label><input type="radio" name="kind" value="${v}" ${i===0?"checked":""}>${t}</label>`).join("")}</div>
      <div class="eve-row">${field("谁给你写信？","author",24,"寄件人名字")}${field("信里怎么叫你？","call",16,"私下的称呼")}</div>
      ${field("有一件想让对方记得的小事吗？","story",120,"那年分蛋糕，我把唯一一颗草莓让给了他。",true)}
      ${s.ai?`<div class="eve-ai">
        <label class="eve-agree"><input type="checkbox" name="ai" aria-controls="eve-persona"><strong>开启 AI 个性化写信</strong></label>
        <p class="muted">勾选后，同意将寄件人、称呼、关系、故事、人设和朋友授权的纸条交给 DeepSeek，创作信件和语音台词。未勾选或生成失败时使用预写信纸。</p>
        <div id="eve-persona" hidden>${field("希望对方用怎样的口吻？","style",120,"作品名、关系、说话习惯，或绝不会说的话。",true)}</div>
      </div>`:""}
      ${agree("同意制作非官方虚构来信，开启好友共谋。朋友看不到登记资料。普通祝福和照片不会用于写信。")}
      <p class="muted">${s.ai?"":"本次使用预写信纸，"}随信附插画和设备合成朗读。每码绑定一棵树。北京时间 12 月 24 日 19:45 前可撤回。</p>
      ${submit("开通隐藏邮路")}</form>${back}`);
    $(panel,"strong").textContent=name;
    if (s.ai) {
      const toggle=$(panel,"[name=ai]");
      const sync=()=>{
        $(panel,"#eve-persona").hidden=!toggle.checked;
        $(panel,"[name=style]").disabled=!toggle.checked;
      };
      toggle.onchange=sync;
      sync();
    }
    bind($(panel,"form"),async data=>{
      await call({...data,action:"open",consent:!!data.consent,ai:!!data.ai});
      location.reload();
    });
    return;
  }
  screen("异世界来信",`<p class="eve-verse">${s.closed?"信已封好，正在赶往你的世界。":s.count?"有人悄悄讲起了你。":"把邀请交给一个懂你的人吧。"}</p>
    <p class="muted">${s.usesAI===true?"AI 个性化写信已开启<br>":s.usesAI===false?"已选择预写信纸<br>":""}已收到 ${s.count} / 8 张共谋纸条<br>北京时间 12 月 24 日 20:00 · 送到原祝福册</p>
    ${s.invite && s.count<8?`<button class="button" data-copy="friend">复制共谋邀请</button>
      <p class="muted">私发给知情的亲友。写完普通祝福后，才会看见共谋邀请。12 月 24 日 19:45 截邮。</p>`:""}
    <button class="button secondary" data-copy="ordinary">复制普通邀请</button>
    <p class="muted">可以公开分享，朋友只会看到原来的祝福页。</p>
    <input readonly hidden aria-label="请手动复制链接"><p role="status"></p>
    <a class="plain" id="calendar" download="圣诞邮局.ics">添加收信提醒到日历</a><br>${back}
    ${s.demo?'<button class="button secondary" data-action="deliver">本地体验 · 模拟平安夜投递</button>':""}
    ${s.closed?"":'<details><summary>管理邀请</summary><button class="plain" data-action="rotate">更换共谋链接</button>　<button class="plain" data-action="cancel">撤回登记</button></details>'}`);
  const status=$(panel,"[role=status]");
  $(panel,"#calendar").href=calendar(id,s.delivery);
  panel.onclick=async e=>{
    const {copy,action}=e.target.dataset;
    if (!copy && !action) return;
    status.textContent="";
    const input=$(panel,"input");
    input.hidden=true;
    if (copy) {
      const link=activityLink("t",id);
      if (copy==="friend") link.hash="eve="+s.invite;
      input.value=link.href;
      try { await navigator.clipboard.writeText(link.href); status.textContent=copy==="friend"?"共谋链接已复制，请私发。":"普通链接已复制。"; }
      catch { input.hidden=false;input.select();status.textContent="请手动复制上方链接。"; }
    } else {
      if (action==="cancel" && !confirm("撤回会清除寄件人资料和所有共谋纸条。普通祝福和本树兑换资格保留。确认撤回？")) return;
      if (action==="rotate" && !confirm("旧共谋链接将失效，已经收到的纸条会保留。确定更换？")) return;
      e.target.disabled=true;
      try { await call({action}); location.reload(); }
      catch(error){status.textContent=error.message;e.target.disabled=false;}
    }
  };
}
function calendar(id,when) {
  const utc=ms=>new Date(ms).toISOString().replace(/[-:]/g,"").slice(0,15)+"Z";
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Branches//Christmas//ZH","BEGIN:VEVENT",
    "UID:"+id+"@branches","DTSTAMP:"+utc(Date.now()),"DTSTART:"+utc(when),"DTEND:"+utc(when+900000),
    "SUMMARY:圣诞邮局 · 记得收信","URL:"+activityLink("owner",id).href,"BEGIN:VALARM","TRIGGER:PT0M",
    "ACTION:DISPLAY","DESCRIPTION:圣诞树上有新的来信","END:VALARM","END:VEVENT","END:VCALENDAR",""];
  return "data:text/calendar;charset=utf-8,"+encodeURIComponent(lines.join("\r\n"));
}

export async function afterGreeting(dialog,id,token,requestId) {
  if (!keyPattern.test(token)) return;
  const key=token;
  const {ai}=await api(endpoint(id,true),{key});
  if (!dialog.open || dialog.querySelector(".eve")) return;
  const box=document.createElement("section");
  box.className="eve";
  box.innerHTML=`<div class="eve-rule">✦</div><h3>还有一件事，想拜托你。</h3>
    <p class="eve-verse">有一个来自很远地方的人，<br>也想给你的朋友写一封圣诞信。<br>那些没能陪在身边的日子，<br>你愿意偷偷讲给这位寄件人听吗？</p>
    <button class="button" data-join>悄悄帮个忙</button>
    <form hidden><label>有哪个瞬间，你觉得这位朋友特别值得被爱？
    <textarea required rows="4" maxlength="120" name="memory" placeholder="也可以写一句你想嘱咐寄件人的话。"></textarea></label>
    ${agree("同意"+(ai?"将这张纸条交给 DeepSeek AI ":"用这张纸条")+"制作虚构来信。收信人会看到原文，其他朋友看不到。请勿填写隐私。")}
    ${submit("悄悄封好")}</form>`;
  dialog.insertBefore(box,$(dialog,"a"));
  const join=$(box,"[data-join]"), form=$(box,"form");
  join.onclick=()=>{join.hidden=true;$(box,".eve-verse").hidden=true;form.hidden=false;$(form,"textarea").focus();};
  bind(form,async data=>{
    await asMember("寄出纸条", user => api(endpoint(id,true),{key:user.token,body:{invite:key,memory:data.memory,consent:!!data.consent,ai,visitorId,requestId}}));
    box.innerHTML='<p class="eve-verse">纸条已经封好。<br>谢谢你，让远方的人也看见了这样的朋友。</p>';
  });
  dialog.addEventListener("close",()=>box.remove(),{once:true});
}

export function attachment(message) {
  const {voice,memories,call,generated}=JSON.parse(message.eve_card);
  const dialog=document.createElement("dialog");
  dialog.className="gift-dialog eve";
  dialog.setAttribute("aria-label","随信明信片");
  dialog.innerHTML=`<canvas width="800" height="1200"></canvas>
    <a download="异世界明信片.png" hidden class="plain">保存明信片</a>
    <button class="button" data-play>▷ 听随信留言</button>
    <p class="muted">${generated?"AI 创作 · ":""}设备合成朗读 · 非本人录音</p><p class="eve-verse" hidden></p>
    <button class="plain" data-close>收好明信片</button>`;
  const play=$(dialog,"[data-play]"), line=$(dialog,".eve-verse");
  line.textContent=voice;
  play.onclick=()=>{
    line.hidden=false;
    if (!window.speechSynthesis) {play.textContent="本设备暂不支持朗读";return;}
    const speech=new SpeechSynthesisUtterance(voice);
    speech.lang="zh-CN";speech.rate=.9;
    speech.onend=()=>{play.disabled=false;play.textContent="▷ 再听一遍";};
    speech.onerror=()=>{play.disabled=false;play.textContent="朗读失败，点此重试";};
    play.disabled=true;
    speechSynthesis.speak(speech);
  };
  const img=new Image();
  img.onload=()=>{
    const canvas=$(dialog,"canvas"),ctx=canvas.getContext("2d");
    ctx.drawImage(img,0,0);
    ctx.textAlign="center";ctx.fillStyle="#ffe1a5";
    ctx.font="27px Georgia";ctx.fillText("✦    24   DEC   ·   2026    ✦",400,109);
    ctx.font='54px "Songti SC",serif';ctx.fillText("致 "+call,400,212,650);
    ctx.font='32px "Songti SC",serif';ctx.fillText("圣诞快乐。",400,287);
    ctx.fillText("—— "+message.author,400,1130,650);
    const save=$(dialog,"a");save.href=canvas.toDataURL();save.hidden=false;
  };
  img.onerror=()=>{$(dialog,"canvas").hidden=true;};
  img.src=new URL("./assets/eve-night.webp",import.meta.url);
  if (memories.length) {
    const details=document.createElement("details");
    details.innerHTML="<summary>朋友眼中的你 · "+memories.length+" 张纸条</summary>";
    for (const memory of memories) {
      const note=document.createElement("p");
      note.textContent=memory;
      details.append(note);
    }
    dialog.insertBefore(details,$(dialog,"[data-close]"));
  }
  $(dialog,"[data-close]").onclick=()=>dialog.close();
  dialog.onclose=()=>{if(play.disabled) window.speechSynthesis?.cancel();dialog.remove();};
  document.body.append(dialog);
  dialog.showModal();
}
