const reserveClient=(()=>{
  const endpoint=["127.0.0.1","localhost"].includes(location.hostname)?"http://127.0.0.1:8788/reserve":"https://branches-api.dearjenniflora.com/reserve";
  const key="branches.reserve.device";
  const account=()=>impressionClient.account();
  function device(){
    let id=localStorage.getItem(key);
    if(!id){
      id=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");
      localStorage.setItem(key,id);
    }
    return id;
  }
  async function call(op,fields={}){
    const user=account(), headers={"Content-Type":"application/json"};
    if(user) headers.Authorization="Bearer "+user.token;
    const body=JSON.stringify({...fields,op,device:user?undefined:device()});
    let res,data;
    try{
      res=await fetch(endpoint,{method:"POST",body,headers,signal:AbortSignal.timeout(35000)});
      data=op==="listen"&&res.ok?await res.blob():await res.json();
    }catch{throw Error("连接中断了，请检查网络后重试。")}
    if(user?.token!==account()?.token) throw Error("账号有变动，请刷新页面。");
    if(!res.ok) throw Error(data.error||"暂时无法连接，请重试。");
    return data;
  }
  const active=()=>!!(account()||localStorage.getItem(key));
  async function mine(offset=0){
    return active()?call("mine",{offset}):{groves:[],notes:[],leaves:[]};
  }
  async function inbox(offset=0){
    const {notes}=await mine(offset);
    return {rows:notes.map(n=>({type:"reserve",key:"reserve/"+n.id,id:n.id,seen:!!n.seen,
      title:"人类经验保留地 · "+(n.scope==="campus"?"":"致")+n.recipient,text:n.note,date:new Date(n.created),href:"./reserve/#note/"+n.id+"/"+offset})),
      next:notes.length===100?()=>inbox(offset+100):null};
  }
  return {call,account,mine,inbox,active};
})();
