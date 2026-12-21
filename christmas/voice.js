import { rate, seconds, wavHeader } from "./voice-format.js";

// Decode on the sender's device, resampling to mono PCM for cross-browser playback.
async function prepare(file, recorded) {
  if (!file?.size || file.size > 8 * 1024 * 1024) throw Error("请选择 8 MB 以内的录音。");
  const Context = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Context) throw Error("请用手机浏览器打开链接添加语音。");
  const ctx = new Context(1, 1, rate);
  const data = await file.arrayBuffer();
  const decoded = await new Promise((ok, reject) => ctx.decodeAudioData(data, ok, reject))
    .catch(() => { throw Error("无法读取这段录音，请换一段或用浏览器打开。"); });
  if (decoded.duration < .5) throw Error("录音太短，请至少说半秒。");
  if (!recorded && decoded.duration > seconds + .05) throw Error("请选一段 30 秒以内的语音。");
  const count = Math.min(decoded.length, seconds * rate);
  const bytes = new Uint8Array(44 + count * 2);
  bytes.set(wavHeader(bytes.length));
  const pcm = new DataView(bytes.buffer, 44);
  const tracks = Array.from({length:decoded.numberOfChannels}, (_,i) => decoded.getChannelData(i));
  for (let i=0; i<count; i++) {
    let v = 0;
    for (const channel of tracks) v += channel[i];
    pcm.setInt16(i*2, Math.max(-1, Math.min(1,v/tracks.length))*32767, true);
  }
  return new Blob([bytes], {type:"audio/wav"});
}

export function voicePicker(form, changed) {
  const get = selector => form.querySelector(selector);
  const record = get("#record-voice"), file = get("#voice-file"), pick = get("#choose-voice");
  const row = get(".voice-preview"), preview = row.querySelector("audio"), clear = get("#clear-voice");
  const status = get("#voice-status");
  let voice, source, stream, recorder, timer, stopTimer, busy = false, run = 0;
  const supported = !!(window.MediaRecorder && navigator.mediaDevices?.getUserMedia);
  function releaseMic() {
    clearInterval(timer);
    clearTimeout(stopTimer);
    stream?.getTracks().forEach(t=>t.stop());
    stream = recorder = null;
    record.classList.remove("recording");
  }
  function controls(working) {
    busy = record.disabled = pick.disabled = clear.disabled = working;
    record.textContent = voice ? "重新录音" : "录语音";
    record.hidden = !supported;
    pick.textContent = supported ? "选录音" : "＋ 选择录音";
  }
  function replace(next) {
    preview.pause();
    if (source) URL.revokeObjectURL(source);
    preview.removeAttribute("src");
    voice = next;
    row.hidden = !voice;
    source = voice && URL.createObjectURL(voice);
    if (source) preview.src = source;
    status.textContent = voice ? "可以先试听。即使匿名，朋友也可能认出你的声音。" : "";
    changed();
  }
  async function finish(input, recorded, token) {
    if (token !== run) return;
    controls(true);
    status.textContent = "正在整理语音…";
    try {
      const wav = await prepare(input, recorded);
      if (token === run) replace(wav);
    } catch (error) {
      if (token === run) status.textContent = error.message + (voice ? " 上一段录音已保留。" : "");
    } finally { if (token === run) controls(false); }
  }
  function stop() {
    if (recorder?.state !== "recording") return;
    record.disabled = true;
    recorder.stop();
    releaseMic();
  }
  function cancel() {
    ++run;
    if (recorder?.state === "recording") recorder.stop();
    releaseMic();
    controls(false);
  }
  record.onclick = async () => {
    if (recorder) return stop();
    if (busy) return;
    const token = ++run;
    preview.pause();
    controls(true);
    status.textContent = "请允许使用麦克风，最长可录 30 秒。";
    try {
      const mic = await navigator.mediaDevices.getUserMedia({audio:true});
      if (token !== run || document.hidden) {
        mic.getTracks().forEach(t=>t.stop());
        if (token === run) cancel();
        return;
      }
      stream = mic;
      const chunks = [];
      const session = recorder = new MediaRecorder(mic);
      session.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      session.onerror = () => {
        if (token !== run) return;
        cancel();
        status.textContent = "录音中断，请重录或选择录音文件。";
      };
      session.onstop = () => {
        if (token !== run) return;
        releaseMic();
        finish(new Blob(chunks, {type:session.mimeType}), true, token);
      };
      session.start();
      const start = Date.now();
      record.disabled = false;
      record.classList.add("recording");
      const tick = () => record.textContent = "■ 停止 " + Math.min(seconds, Math.floor((Date.now()-start)/1000)) + "s";
      status.textContent = "正在录音，30 秒后自动停止。";
      tick();
      timer = setInterval(tick, 250);
      stopTimer = setTimeout(stop, seconds*1000);
    } catch {
      if (token !== run) return;
      cancel();
      status.textContent = "麦克风不可用。可点「选录音」上传，或在浏览器中允许麦克风。";
    }
  };
  pick.onclick = () => file.click();
  file.onchange = () => {
    const input=file.files[0];
    file.value="";
    if (input && !busy) finish(input,false,++run);
  };
  clear.onclick = () => { replace(); controls(false); };
  form.addEventListener("reset", () => { cancel(); replace(); });
  form.addEventListener("submit", event => {
    if (busy) {
      event.preventDefault();
      event.stopImmediatePropagation();
      status.textContent = recorder ? "请先停止录音，再送出祝福。" : "请等语音准备好再送出。";
    } else preview.pause();
  }, true);
  document.addEventListener("visibilitychange", () => { if (document.hidden) { stop(); preview.pause(); } });
  window.addEventListener("pagehide", () => { if (busy) cancel(); preview.pause(); });
  controls(false);
  return () => voice;
}
