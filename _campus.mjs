const normalize=s=>s.normalize("NFKC").replace(/\s+/g,"").toLowerCase();
const aliases={"北大":"北京大学","清华":"清华大学","人大":"中国人民大学","北师大":"北京师范大学","复旦":"复旦大学","上交":"上海交通大学","浙大":"浙江大学","南大":"南京大学","中大":"中山大学","武大":"武汉大学","华科":"华中科技大学","华师大":"华东师范大学","川大":"四川大学","中科大":"中国科学技术大学","北航":"北京航空航天大学","西交":"西安交通大学","厦大":"厦门大学","哈工大":"哈尔滨工业大学","苏大":"苏州大学","北邮":"北京邮电大学","中传":"中国传媒大学"};
const areas=8;
export async function directory({b,db,first,all,sql,offset,clean,hash,fail,send}){
  const title=clean(b.q,60).replace(/\s+/g," ").trim();
  const query=normalize(title),canonical=Object.hasOwn(aliases,query)?aliases[query]:query;
  if(b.op==="schools"){
    const schools=await all(`SELECT id,title,region,code,
      (SELECT COUNT(*) FROM reserve_leaves WHERE grove=s.id) AS total
      FROM reserve_schools s WHERE instr(canonical,?) OR instr(region,?) OR canonical=?
      ORDER BY (canonical=?) DESC,total DESC,(code IS NULL),length(title),code,title LIMIT 13 OFFSET ?`,
      query,query,canonical,canonical,offset);
    return send({schools:schools.slice(0,12),more:schools.length>12});
  }
  const existing=await first("SELECT id FROM reserve_schools WHERE canonical=?",canonical);
  if(existing)return send(existing);
  if(canonical.length<4||!/^[-\p{L}\p{N}()·.'’&]+$/u.test(canonical)||
     !/校|学院|大学|中学|小学|書院|學|school|univ|college|institute/i.test(canonical) || /\d{7}/.test(canonical))
    return fail("请填写学校全称，校区和学院可在投稿时单独注明。");
  const id=(await hash("community-school/"+canonical)).slice(0,32);
  await db.batch([
    sql("INSERT OR IGNORE INTO reserve_schools VALUES(?,?,?,'同学补录',NULL)",id,canonical,title),
    sql("INSERT OR IGNORE INTO reserve_groves SELECT id,'',title,'','campus','',1,0 FROM reserve_schools WHERE canonical=?",canonical)
  ]);
  return send(await first("SELECT id FROM reserve_schools WHERE canonical=?",canonical));
}
const meta="c.kind,c.parent,c.area,c.place,c.campus,c.department,c.school_year,c.role";
const summary=`l.id,l.recipient,l.signature,l.category,l.mime,l.created,substr(l.story,1,100) AS excerpt,${meta},
  (SELECT COUNT(*) FROM reserve_campus WHERE parent=l.id) AS replies,
  (SELECT COUNT(*) FROM reserve_checks WHERE leaf=l.id AND verdict='yes') AS fresh,
  (SELECT COUNT(*) FROM reserve_checks WHERE leaf=l.id AND verdict='no') AS stale`;
const join=" FROM reserve_leaves l JOIN reserve_campus c ON c.leaf=l.id ";
export async function schoolFeed({b,first,all,clean,send,grove,offset}){
  const gid=grove.id;
  const school=await first("SELECT title,region,id,code FROM reserve_schools WHERE id=?",gid);
  const clauses=["l.grove=?"],args=[gid];
  for(const key of ["area","category"]){
    if(Number.isInteger(b[key])&&b[key]>=0){clauses.push((key==="area"?"c.area":"l.category")+"=?");args.push(b[key])}
  }
  for(const key of ["campus","department","kind"]){
    const value=clean(b[key],32);
    if(value){clauses.push("c."+key+"=?");args.push(value)}
  }
  const q=clean(b.q,48);
  if(q){
    clauses.push("(instr(l.recipient,?) OR instr(l.story,?) OR instr(c.place,?) OR instr(c.department,?) OR instr(c.campus,?))");
    args.push(q,q,q,q,q);
  }
  const [items,filters,counts]=await Promise.all([
    all("SELECT "+summary+join+"WHERE "+clauses.join(" AND ")+" ORDER BY l.created DESC,l.id LIMIT 13 OFFSET ?",...args,offset),
    all("SELECT DISTINCT c.campus,c.department"+join+"WHERE l.grove=? LIMIT 1500",gid),
    all("SELECT c.area,COUNT(*) AS n"+join+"WHERE l.grove=? GROUP BY c.area",gid)
  ]);
  return send({school,items:items.slice(0,12),more:items.length>12,counts,
    campuses:[...new Set(filters.map(f=>f.campus).filter(Boolean))].sort(),
    departments:[...new Set(filters.map(f=>f.department).filter(Boolean))].sort()});
}
export async function campusWrite({b,me,clean,sql,first,grove,now,uid},lid,batch){
  const {kind,area,category}=b,place=clean(b.place,36),campus=clean(b.campus,24),
    department=clean(b.department,24),year=clean(b.year,4),role=clean(b.role,8);
  if(!["story","ask"].includes(kind)||!Number.isInteger(area)||area<0||area>=areas||
    !Number.isInteger(category)||category<0||category>9)return "请选择地点和主题。";
  if((year&&(!/^\d{4}$/.test(year)||+year<1900||+year>new Date().getUTCFullYear()+1))||
    !["","在校生","毕业生","新生","教职工"].includes(role))return "请检查入学年份和身份。";
  for(const s of [b.recipient,b.story,b.signature,place,campus,department].filter(v=>typeof v==="string")){
    if(/1[3-9]\d{9}|(?:微信|QQ|电话|学号|手机号)\s*[:：]?\s*[\da-z_-]{5,}|(?:宿舍|寝室|公寓)\s*[\d一二三四五六七八九十号楼栋区座 -]*\d{3,4}|(?:住在|我住)\S{0,8}\d{3,4}室/i.test(s.normalize("NFKC")))return "请去掉个人联系方式、学号或宿舍门牌，再公开分享。";
  }
  let parent=null;
  if(b.parent){
    if(kind!=="story"||typeof b.parent!=="string"||!/^[a-f0-9]{32}$/.test(b.parent))return "请重新选择要回应的叶子。";
    const target=await first("SELECT l.writer,c.kind"+join+"WHERE l.id=? AND l.grove=?",b.parent,grove.id);
    if(!target)return "原帖不存在或不属于这所学校。";
    parent=b.parent;
    if(target.writer!==me)batch.push(sql("INSERT INTO reserve_notes VALUES(?,?,?,?,?,0)",uid(),parent,"campus/"+lid,
      target.kind==="ask"?"有同学回答了你的提问，点开原帖看看吧。":"有同学为这条经验补充了新线索，点开原帖看看吧。",now));
  }
  batch.push(sql("INSERT INTO reserve_campus VALUES(?,?,?,?,?,?,?,?,?)",lid,kind,parent,area,place,campus,department,year,role));
}
export async function readCampus({id,me,first,all,offset}){
  const data=await first("SELECT "+meta+" FROM reserve_campus c WHERE leaf=?",id);
  const checks=await first(`SELECT COUNT(*) FILTER(WHERE verdict='yes') AS fresh,
    COUNT(*) FILTER(WHERE verdict='no') AS stale,COUNT(*) FILTER(WHERE thanks=1) AS grateful,
    MAX(CASE WHEN verdict!='' THEN checked END) AS lastCheck,
    MAX(CASE WHEN actor=? THEN verdict END) AS verdict,MAX(CASE WHEN actor=? THEN thanks END) AS thanked
    FROM reserve_checks WHERE leaf=?`,me,me,id);
  const replies=await all("SELECT "+summary+join+"WHERE c.parent=? ORDER BY l.created DESC,l.id LIMIT 13 OFFSET ?",id,offset);
  const parent=data.parent?await first("SELECT id,recipient FROM reserve_leaves WHERE id=?",data.parent):null;
  return {...data,checks,parent,replies:replies.slice(0,12),more:replies.length>12};
}
export async function checkCampus({id,b,me,now,first,run,fail,send}){
  const item=await first("SELECT kind FROM reserve_campus WHERE leaf=?",id);
  if(item?.kind!=="story")return fail("只能给校园经验反馈。");
  if(b.vote==="thanks"){
    await run("INSERT INTO reserve_checks(leaf,actor,thanks) VALUES(?,?,1) ON CONFLICT(leaf,actor) DO UPDATE SET thanks=1-thanks",id,me);
  }else if(["yes","no"].includes(b.vote)){
    await run(`INSERT INTO reserve_checks(leaf,actor,verdict,checked) VALUES(?,?,?,?)
      ON CONFLICT(leaf,actor) DO UPDATE SET verdict=CASE WHEN verdict=excluded.verdict THEN '' ELSE excluded.verdict END,checked=excluded.checked`,id,me,b.vote,now);
  }else return fail("请重新选择。");
  return send({ok:true});
}
