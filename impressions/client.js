const impressionClient = (() => {
  const local = ["localhost","127.0.0.1"].includes(location.hostname);
  const endpoint = local ? "http://127.0.0.1:8788" :
    "https://branches-api.dearjenniflora.com";
  const key = "branches.impressions.device";
  function account() {
    const u = JSON.parse(localStorage.getItem("branches.christmas.account") || "null");
    return /^[a-f0-9]{64}$/.test(u?.token) ? u : null;
  }
  const hasPrevious=()=>/^[a-f0-9]{64}$/.test(localStorage.getItem(key)||"");
  async function request(operation, fields={}, legacy=false) {
    const user = account();
    if(!user)throw Object.assign(new Error("请先登录枝间。"),{status:401});
    const headers = {"Content-Type":"application/json",Authorization:"Bearer "+user.token};
    const body = JSON.stringify({action:"impressions",operation,...fields,legacy,device:legacy?localStorage.getItem(key):undefined});
    let data,response;
    try {
      response = await fetch(endpoint,{method:"POST",headers,body,signal:AbortSignal.timeout(16000)});
      data = await response.json();
    } catch { throw new Error("连接失败，请检查网络后重试。"); }
    if (!response.ok) {
      if(response.status===401 && user && user.token===account()?.token){
        const {saveAccount}=await import("../christmas/client.js?v=20");
        if(user.token===account()?.token)saveAccount(null);
      }
      throw Object.assign(new Error(data.error || "暂时无法打开印象簿。"),{status:response.status});
    }
    if (user?.token!==account()?.token) throw new Error("账号有变动，请刷新。");
    return data;
  }
  async function books(legacy=false) {
    if (!account() || (legacy && !hasPrevious())) return [];
    return (await request("books",{},legacy)).books;
  }
  async function readAll(id) {
    let page,legacy=false;
    try { page=await request("read",{id}); }
    catch(e) {
      if(e.status!==403 || !hasPrevious())throw e;
      legacy=true;
      page=await request("read",{id},true);
      page.book.legacy=true;
    }
    let before = page.before;
    while (before) {
      const next = await request("read",{id,before},legacy);
      page.cards.push(...next.cards);
      before=next.before;
    }
    return page;
  }
  const seen = id => !!localStorage.getItem("branches.impression.read."+id);
  function mark(id) { localStorage.setItem("branches.impression.read."+id,"1"); }
  return {account,request,books,hasPrevious,readAll,seen,mark};
})();
