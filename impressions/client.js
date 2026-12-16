const impressionClient = (() => {
  const local = ["localhost","127.0.0.1"].includes(location.hostname);
  const endpoint = local ? "http://127.0.0.1:8788" :
    "https://branches-api.dearjenniflora.com";
  const key = "branches.impressions.device";
  function account() {
    const u = JSON.parse(localStorage.getItem("branches.christmas.account") || "null");
    return /^[a-f0-9]{64}$/.test(u?.token) ? u : null;
  }
  function device() {
    let value = localStorage.getItem(key);
    if (!value) {
      value = Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");
      localStorage.setItem(key,value);
    }
    return value;
  }
  async function request(operation, fields={}) {
    const user = account();
    const headers = {"Content-Type":"application/json"};
    if (user) headers.Authorization = "Bearer "+user.token;
    const body = JSON.stringify({action:"impressions",operation,...fields,device:user ? undefined : device()});
    let data,response;
    try {
      response = await fetch(endpoint,{method:"POST",headers,body,signal:AbortSignal.timeout(16000)});
      data = await response.json();
    } catch { throw new Error("连接失败，请检查网络后重试。"); }
    if (!response.ok) throw new Error(data.error || "暂时无法打开印象簿。");
    if (user?.token!==account()?.token) throw new Error("账号有变动，请刷新。");
    return data;
  }
  async function books() {
    if (!account() && !localStorage.getItem(key)) return [];
    return (await request("books")).books;
  }
  async function readAll(id) {
    const page = await request("read",{id});
    let before = page.before;
    while (before) {
      const next = await request("read",{id,before});
      page.cards.push(...next.cards);
      before=next.before;
    }
    return page;
  }
  const seen = id => !!localStorage.getItem("branches.impression.read."+id);
  function mark(id) { localStorage.setItem("branches.impression.read."+id,"1"); }
  return {account,request,books,readAll,seen,mark};
})();
