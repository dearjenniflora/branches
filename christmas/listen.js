// Fetch private audio only on request. Never put an owner credential in a URL.
let active;
export function pauseVoice() {
  active?.pause();
  active = null;
}
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseVoice(); });
window.addEventListener("pagehide",pauseVoice);
export function voicePlayer(load) {
  const box = document.createElement("div");
  box.style.cssText = "flex:none;width:100%;max-width:310px;margin:7px auto;text-align:center";
  const play = document.createElement("button");
  play.type = "button";
  play.textContent = "▷ 听语音祝福";
  play.style.cssText = "width:auto;min-height:36px;height:auto;padding:5px 14px;border:1px solid #ba9659;border-radius:25px;background:#24483f;color:#fff1ce;font:500 14px/1.5 serif";
  box.append(play);
  play.onclick = async event => {
    event.stopPropagation();
    play.disabled = true;
    play.textContent = "正在取语音…";
    try {
      const file = await load();
      const reader = new FileReader();
      const data = await new Promise((resolve,reject) => {
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      if (!box.isConnected) return;
      const audio = new Audio(data);
      audio.controls = true;
      audio.style.cssText = "display:block;width:100%;height:38px";
      audio.setAttribute("aria-label","语音祝福");
      audio.onplay = () => { if (active !== audio) pauseVoice(); active = audio; };
      box.replaceChildren(audio);
      if (!document.hidden && box.getClientRects().length) await audio.play().catch(()=>{});
    } catch {
      play.textContent = "取语音失败，点击重试";
      play.disabled = false;
    }
  };
  return box;
}
