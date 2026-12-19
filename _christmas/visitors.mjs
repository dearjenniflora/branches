// The database keeps one row per browser and Beijing day. No raw UA, IP,
// referrer URL, invite target, message, or account credential in analytics.
function environment(request) {
  const ua = request.headers.get("User-Agent") || "";
  if (/MicroMessenger/i.test(ua)) return "微信内";
  if (/XiaoHongShu/i.test(ua)) return "小红书内";
  if (/Android|iPhone|iPad|Mobile/i.test(ua)) return "其他移动端";
  return ua ? "电脑或其他" : "未知";
}

export function dailyVisit(db, request, visitor, event, page) {
  const guest = event === "guest" || event === "qr";
  const qr = event === "qr";
  const view = event === "page";
  return db.prepare(`
    INSERT INTO activity_daily(day,visitor_id,guest,qr,posters,complete_day,
      first_at,last_at,environment,landing_views,owner_views,lights_views,guest_views,qr_views,other_views)
    VALUES(date('now','+8 hours'),?,?,?,?,1,
      strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),?,?,?,?,?,?,?)
    ON CONFLICT(day,visitor_id) DO UPDATE SET
      guest=MAX(guest,excluded.guest), qr=MAX(qr,excluded.qr), posters=posters+excluded.posters,
      first_at=COALESCE(first_at,excluded.first_at), last_at=excluded.last_at,
      environment=excluded.environment, landing_views=landing_views+excluded.landing_views,
      owner_views=owner_views+excluded.owner_views, lights_views=lights_views+excluded.lights_views,
      guest_views=guest_views+excluded.guest_views, qr_views=qr_views+excluded.qr_views,
      other_views=other_views+excluded.other_views
  `).bind(visitor,+guest,+qr,+(event==="poster"),environment(request),
    +(view && page==="landing"),+(view && page==="owner"),+(view && page==="lights"),
    +guest,+qr,+(view && !["landing","owner","lights"].includes(page)));
}

const code = "upper(substr(replace(visitor_id,'-',''),1,12))";
const views = "landing_views+owner_views+lights_views+guest_views+other_views";

// A tree name is evidence of a creation on this browser only. Never join
// correspondence or infer an identity from a recipient, sender or owner link.
export async function visitorReport(db, start, params, size, fail) {
  const term = (params.get("q") || "").trim();
  const offset = Number(params.get("offset") || 0);
  if (term.length > 64 || !Number.isSafeInteger(offset) || offset < 0) fail(400,"查询条件无效。");
  const detail = params.get("visitor");
  if (detail !== null) {
    if (!/^[A-F0-9]{12}$/.test(detail)) fail(400,"访客编号无效。");
    // Never combine timelines if two UUIDs happen to share a short code.
    const match = await db.prepare(`SELECT COUNT(DISTINCT visitor_id) AS n FROM activity_daily
      WHERE day>=? AND ${code}=?`).bind(start,detail).all();
    if (match.results[0].n > 1) fail(409,"访客短编号重复，无法单独显示明细。");
    const {results} = await db.prepare(`
      SELECT day,first_at,last_at,environment,complete_day AS complete,
        ${views} AS views,landing_views,owner_views,lights_views,guest_views,qr_views,
        other_views,guest,qr,posters FROM activity_daily
      WHERE day>=? AND ${code}=?
      ORDER BY day DESC LIMIT ? OFFSET ?
    `).bind(start,detail,size+1,offset).all();
    return {rows:results.slice(0,size),more:results.length>size};
  }

  const filter = params.get("filter") || "all";
  const filters = {all:"1", planted:"trees IS NOT NULL", anonymous:"trees IS NULL", returning:"active_days>1", qr:"v.qr=1"};
  if (!Object.hasOwn(filters,filter)) fail(400,"筛选条件无效。");
  const {results} = await db.prepare(`
    WITH activity AS (
      SELECT visitor_id,${code} AS code,MIN(day) AS first_day,MAX(day) AS last_day,
        COUNT(*) AS active_days,MIN(complete_day) AS complete,
        SUM(${views}) AS views,SUM(posters) AS posters,
        MAX(guest) AS guest,MAX(qr) AS qr,SUM(guest_views) AS guest_views,
        SUM(qr_views) AS qr_views,SUM(landing_views) AS landing_views,
        SUM(owner_views) AS owner_views,SUM(lights_views) AS lights_views,SUM(other_views) AS other_views
      FROM activity_daily WHERE day>=? GROUP BY visitor_id
    ), profiles AS (
      SELECT t.visitor_id, json_group_array(json_object(
        'name',t.name,'code',substr(t.id,1,8),'created',t.created_at,
        'friend',a.rowid,'registered',datetime(a.created_at,'unixepoch')||'Z'
      )) AS trees, group_concat(t.name||' '||substr(t.id,1,8)||' '||coalesce('第'||a.rowid||'位朋友',''),' ') AS keywords
      FROM trees t LEFT JOIN postal_trees p ON p.tree_id=t.id
      LEFT JOIN postal_accounts a ON a.username=p.username GROUP BY t.visitor_id
    )
    SELECT v.code,v.first_day,v.last_day,v.active_days,v.complete,v.views,v.posters,
      v.guest,v.qr,v.guest_views,v.qr_views,v.landing_views,v.owner_views,v.lights_views,v.other_views,
      f.first_at,l.last_at,l.environment,p.trees
    FROM activity v
    JOIN activity_daily f ON f.visitor_id=v.visitor_id AND f.day=v.first_day
    JOIN activity_daily l ON l.visitor_id=v.visitor_id AND l.day=v.last_day
    LEFT JOIN profiles p ON v.visitor_id=p.visitor_id
    WHERE ${filters[filter]} AND (instr(v.code,upper(?)) OR instr(lower(p.keywords),lower(?)))
    ORDER BY v.last_day DESC,l.last_at DESC,v.code,v.visitor_id LIMIT ? OFFSET ?
  `).bind(start,term,term,size+1,offset).all();
  return {more:results.length>size,rows:results.slice(0,size).map(row=>({...row,trees:JSON.parse(row.trees || "[]")}))};
}
