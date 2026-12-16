export const modelEnabled = env => !!env.EVE_WRITER;


function compose(p, memory) {
  if (p.kind === "dream" && memory && /草莓/.test(memory) && /草莓/.test(p.story) &&
      /一整盒/.test(memory) && /让给|留给|分给/.test(memory) && !/过敏|不能吃|讨厌/.test(memory+p.story)) {
    return {
      body:p.call+"，\n你的朋友偷偷叮嘱我，买草莓的时候，要买一整盒。\n看来，把最后一颗让给别人这种事，你已经很熟练了。\n今年我先挑了最甜的那一颗。\n张嘴。\n圣诞快乐。",
      audio:p.call+"，今年轮到我不喜欢吃草莓了。圣诞快乐。"
    };
  }
  const intro = memory ? "有人托邮差捎来一张纸条。\n「" + memory + "」\n" :
    p.story ? "翻到你留给我的那一页。\n「" + p.story + "」\n" : "";
  const close = {
    dream: memory ? "读到这里，我有一点羡慕。那些我没赶上的日子，有人离你那么近，连这样的小事都记得。\n今晚的位置，留给我好不好？" :
      "窗上落了雪。我用手指写了一遍你的名字，又呵了口气，把我们两个的名字挨在一起。今晚，陪我等雪停吧。",
    fave: "一直都是你在读我的故事。今晚换我翻开你这一年的其中一页。\n要是明年还能读到下一页，我会很高兴。",
    idol: "如果今晚有一束追光可以交给我，我想让它在台下多停一会儿。想把掌声也送给那个总在为别人鼓掌的你。"
  }[p.kind];
  const audio = {dream:"今晚，换我等你。",fave:"你的故事，我还想听下去。",idol:"这一声谢谢，是给你的。"}[p.kind];
  return {body:p.call + "，\n" + intro + close + "\n圣诞快乐。", audio:p.call + "，圣诞快乐。" + audio};
}

function formatLetter(result, p) {
  if (typeof result?.body !== "string" || typeof result.audio !== "string") return null;
  const stripCall = text => {
    text = text.trim();
    return text.startsWith(p.call) ? text.slice(p.call.length).replace(/^[，,:：、\s]+/u,"") : text;
  };
  const body=stripCall(result.body).replace(/\n{2,}/g,"\n");
  const audio=stripCall(result.audio).replace(/\s+/g," ");
  const both=body+" "+audio;
  if (body.length<45 || body.length>290 || !audio || audio.length>50 ||
      /https?:|www\.|[\x00<>]|[a-f0-9]{64}|加我微信|作为(?:一名|一个)?AI/i.test(both) ||
      (p.kind!=="dream" && /恋人|恋爱|亲吻|宝贝|老婆|老公|我爱你|只属于你/.test(both))) return null;
  return {body:p.call+"，\n"+body, audio:p.call+"，"+audio, generated:true};
}

export async function writeLetter(env, p, memories) {
  if (p.ai && modelEnabled(env)) {
    // Keep this list explicit. Never forward an order, owner key or ordinary message.
    const {kind,author,call,story,style}=p;
    const material={kind,author,call,story,style,memory:memories};
    for (let attempt=0; attempt<2; attempt++) {
      try {
        const letter=formatLetter(await env.EVE_WRITER.compose(material),p);
        if (letter) return letter;
      } catch { /* The provider response may contain private data. */ }
    }
    console.warn("Eve: generation unavailable, using a prepared letter.");
  }
  return {...compose(p,memories[0] || ""),generated:false};
}
