const invitation = ["打开邀请链接","留言页加载成功","填写祝福或选好照片","点击送出","送出成功"];
const feedback = { loadError:"加载失败", photo:"选好照片", invalid:"填写不完整", error:"提交失败", create:"送出后点去种树", planted:"点击后成功种树" };
const definitions = {
  qr: ["二维码留言", invitation, feedback],
  link: ["普通链接留言", invitation, feedback],
  plant: ["种树", ["打开种树表单","填写名字","点击创建","创建成功","进入新树主页","开始邀请","海报就绪或链接复制成功"],
    { demo:"体验心愿树", error:"创建失败" }],
  poster: ["海报分享", ["进入树主页","打开海报编辑器","生成海报","系统分享返回成功或自报已分享"],
    { download:"点击下载", native:"点击系统分享", shared:"系统分享返回成功", manual:"点了我已分享", error:"海报生成失败" }],
  copy: ["链接邀请", ["进入树主页","点击复制邀请","复制成功"], { fallback:"转为手动复制" }],
  read: ["查看祝福", ["进入树主页","打开互动树","互动树加载就绪"], { book:"打开祝福册", album:"查看导出预览", exported:"生成导出文件" }],
  album: ["祝福册导出", ["打开导出页","预览加载成功","已有来信","可导出","点击导出","文件生成成功"],
    { loadError:"预览加载失败", error:"导出失败", locked:"尚未解锁", checkout:"点去购买", refresh:"刷新权限" }],
  join: ["分享后注册", ["出现注册邀请","点注册并保存","显示注册表单","提交注册","注册成功","绑定成功"],
    { skip:"下次再说", error:"注册失败", bindError:"绑定失败" }]
};
const dayOf = ms => new Date(ms+28800000).toISOString().slice(0,10);

// A step is the furthest point reached in one path. MAX and bitwise OR
// make retries, pagehide beacons and reversed arrival order idempotent.
export async function recordProgress(db, browser, entries, fail) {
  if (!Array.isArray(entries) || !entries.length || entries.length > 10) fail(400,"进度格式无效。");
  const now = Date.now(), today = dayOf(now), yesterday = dayOf(now-86400000);
  const writes = entries.map(entry => {
    const {flow, stage, actions, day} = entry || {};
    if (typeof flow !== "string" || !Object.hasOwn(definitions, flow)) fail(400,"未知的统计路径。");
    const [,labels,options] = definitions[flow], names = Object.keys(options);
    if (!Number.isInteger(stage) || stage < 1 || stage > labels.length || !Array.isArray(actions) ||
        actions.length > names.length || actions.some(a => !names.includes(a))) fail(400,"进度格式无效。");
    const bits = actions.reduce((n,a)=>n | (1 << names.indexOf(a)),0);
    return db.prepare(`INSERT INTO postal_funnel(day,flow,browser,stage,actions) VALUES (?,?,?,?,?)
      ON CONFLICT(day,flow,browser) DO UPDATE SET stage=MAX(stage,excluded.stage),actions=actions|excluded.actions
      WHERE stage<excluded.stage OR (actions|excluded.actions)<>actions`)
      .bind(day===yesterday ? yesterday : today,flow,browser,stage,bits);
  });
  await db.batch(writes);
}

export async function funnelReport(db,start) {
  // Deduplicate again across days. Separate paths can legitimately overlap.
  const {results} = await db.prepare(`
    WITH people AS (
      SELECT flow,browser,MAX(stage) AS furthest,
        MAX(actions&1) AS a,MAX(actions&2) AS b,MAX(actions&4) AS c,
        MAX(actions&8) AS d,MAX(actions&16) AS e,MAX(actions&32) AS f
      FROM postal_funnel WHERE day>=? GROUP BY flow,browser
    )
    SELECT flow,furthest,COUNT(*) AS n,SUM(a>0) AS x0,SUM(b>0) AS x1,SUM(c>0) AS x2,
      SUM(d>0) AS x3,SUM(e>0) AS x4,SUM(f>0) AS x5 FROM people GROUP BY flow,furthest
  `).bind(start).all();
  const paths=Object.entries(definitions).map(([id,[title,labels,options]])=>{
    const rows=results.filter(r=>r.flow===id);
    const steps=labels.map((label,i)=>({label,count:rows.reduce((n,r)=>n+(r.furthest>i?r.n:0),0)}));
    const actions=Object.values(options).map((label,i)=>({label,count:rows.reduce((n,r)=>n+r["x"+i],0)}));
    return {id,title,steps,actions};
  });
  const {started}=await db.prepare("SELECT started FROM postal_funnel_start WHERE id=1").first();
  // Before QR counters existed, a daily QR flag still proves at least one load.
  const history=await db.prepare(`SELECT COUNT(DISTINCT CASE WHEN qr=1 THEN visitor_id END) AS visitors,
    COALESCE(SUM(MAX(qr_views,qr)),0) AS opens, MIN(CASE WHEN qr=1 THEN complete_day END) AS complete
    FROM activity_daily WHERE day>=?`).bind(start).first();
  return {paths,started,history};
}
