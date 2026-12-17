const label=t=>Math.floor(t/60)+":"+String(t%60).padStart(2,"0");
const encode=blob=>new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result.split(",")[1]);
  reader.onerror=()=>reject(Error("读取录音失败。"));
  reader.readAsDataURL(blob);
});
export function recordBox(box,toast){
  let stream,recorder,timer,url,file,seconds,disposed=false,busy=false;
  const stopMic=()=>{clearInterval(timer);stream?.getTracks().forEach(track=>track.stop())};
  const clear=()=>{if(url)URL.revokeObjectURL(url);file=null;url=null};
  const supported=navigator.mediaDevices?.getUserMedia&&window.MediaRecorder;
  function draw(){
    box.innerHTML=`<div class="row"><button type="button" class="btn warn" id="mic">● 开始录音</button><label class="btn">选取录音<input type="file" hidden accept="audio/webm,audio/mp4,audio/ogg,audio/mpeg,audio/wav,.m4a"></label></div>
      <small>最长 3 分钟 · 1.5 MB 以内 · 可先试听</small>`;
    const mic=box.querySelector("#mic");
    if(!supported)mic.hidden=true;
    mic.onclick=start;
    box.querySelector("input").onchange=e=>{if(e.target.files[0])preview(e.target.files[0])};
  }
  async function preview(blob,duration){
    if(disposed)return;
    busy=true;
    try{
      if(!blob.size||blob.size>1500000)throw Error("录音为空或超过 1.5 MB，请换一段更短的。");
      url=URL.createObjectURL(blob);
      box.innerHTML='<audio controls playsinline></audio><small>正在读取录音…</small>';
      const audio=box.querySelector("audio");
      audio.src=url;
      if(!duration)duration=await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error("无法读取音频时长，请换一个文件。")),9000);
        audio.onloadedmetadata=()=>{clearTimeout(timeout);resolve(audio.duration)};
        audio.onerror=()=>{clearTimeout(timeout);reject(Error("请选取可播放的录音。"))};
      });
      if(!Number.isFinite(duration)||duration<=0||duration>181)throw Error("请使用 3 分钟以内的有效录音。");
      file=blob;seconds=duration;
      box.querySelector("small").textContent="录音时长 "+label(Math.ceil(seconds));
      box.insertAdjacentHTML("beforeend",'<button type="button" class="text warn">移除录音</button>');
      box.querySelector("button").onclick=()=>{audio.pause();clear();draw()};
    }catch(e){clear();draw();toast(e.message)}
    finally{busy=false}
  }
  async function start(){
    busy=true;
    box.textContent="等待麦克风授权…";
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1}});
      if(disposed){stopMic();return}
      const mimeType=["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"].find(type=>MediaRecorder.isTypeSupported(type));
      recorder=new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),audioBitsPerSecond:48000});
      const startTime=performance.now(),chunks=[];
      let elapsed=0,size=0;
      box.innerHTML='<button class="btn warn" type="button">■ 停止录音　0:00</button><small>最长 3 分钟，完成后可试听</small>';
      const btn=box.querySelector("button");
      const stop=()=>{if(recorder.state==="recording"){elapsed=(performance.now()-startTime)/1000;recorder.stop()}stopMic()};
      btn.onclick=stop;
      recorder.ondataavailable=e=>{chunks.push(e.data);size+=e.data.size;if(size>1410000)stop()};
      recorder.onstop=()=>{
        stopMic();
        const type=recorder.mimeType||chunks[0]?.type;
        preview(new Blob(chunks,{type}),elapsed||(performance.now()-startTime)/1000);
      };
      recorder.start(500);
      timer=setInterval(()=>{
        const t=(performance.now()-startTime)/1000;btn.textContent="■ 停止录音　"+label(Math.floor(t));
        if(t>=180)stop();
      },250);
    }catch{busy=false;stopMic();draw();toast("无法使用麦克风，请检查授权或选取录音。")}
  }
  draw();
  return {
    async value(){
      if(busy)throw Error("请先完成录音。");
      if(!file)return null;
      return {audio:await encode(file),mime:file.type.split(";")[0],seconds};
    },
    dispose(){disposed=true;if(recorder?.state==="recording")recorder.stop();stopMic();clear()}
  };
}
