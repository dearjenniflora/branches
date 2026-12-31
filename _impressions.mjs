// The caller supplies a verified account or a hashed, high-entropy device key.
// Only a public book ID ever travels in an invitation.
const validId = id => typeof id === "string" && /^[a-f0-9]{32}$/.test(id);
function clean(s, max) {
  if (typeof s !== "string") return "";
  const text = s.trim();
  return text.length <= max && !/[\x00-\x08\x0b-\x1f]/.test(text) ? text : "";
}
// Keep the original (owner_hash, year) constraint and all existing invitation IDs.
// A distinct key per occasion lets the same pair exchange cards twice in one year.
const bookFields = `id, year, name, open,
  CASE WHEN owner_hash LIKE 'grad:%' THEN 'graduation' ELSE 'annual' END AS kind`;
const thisYear = () => new Date(Date.now()+8*3600000).getUTCFullYear();

export async function impressions(db, body, owner, headers) {
  const {operation, id, year = thisYear()} = body;
  const send = (data, status = 200) => Response.json(data, {
    status, headers: {...headers, "Cache-Control":"no-store"}
  });
  const error = (message, status = 400) => send({error:message}, status);
  if (!owner) return error("缺少印象簿凭证", 401);

  const graduate = "grad:"+owner;
  if (operation === "books") {
    const {results} = await db.prepare(
      "SELECT "+bookFields+" FROM impression_books WHERE owner_hash IN (?,?) ORDER BY year DESC,kind"
    ).bind(owner,graduate).all();
    return send({books:results});
  }

  if (operation === "read" || operation === "toggle") {
    if (!validId(id)) return error("印象簿链接有误");
    const book = await db.prepare(
      "SELECT "+bookFields+" FROM impression_books WHERE id=? AND owner_hash IN (?,?)"
    ).bind(id,owner,graduate).first();
    if (!book) return error("请用创建时的账号或浏览器打开这本印象簿。",403);
    if (operation === "toggle") {
      if (typeof body.open !== "boolean") return error("请选择是否接收新印象");
      await db.prepare("UPDATE impression_books SET open=? WHERE id=?").bind(+body.open,id).run();
      return send({ok:true});
    }
    const before = body.before ?? Number.MAX_SAFE_INTEGER;
    if (!Number.isSafeInteger(before) || before<1) return error("页码有误");
    const {results} = await db.prepare(`
      SELECT c.id,c.sender,c.first,c.now,c.wish,c.created_at,b.name,r.id IS NOT NULL AS replied
      FROM impression_cards c JOIN impression_books b ON b.id=c.sender
      LEFT JOIN impression_cards r ON r.sender=c.recipient AND r.recipient=c.sender
      WHERE c.recipient=? AND c.id<? ORDER BY c.id DESC LIMIT 51
    `).bind(id,before).all();
    return send({book,cards:results.slice(0,50),before:results.length>50 ? results[49].id : null});
  }

  if (!["visit","send","create"].includes(operation)) return error("不支持的操作");
  let target;
  if (operation!=="create") {
    if (!validId(id)) return error("邀请链接有误");
    target = await db.prepare("SELECT "+bookFields+" FROM impression_books WHERE id=?").bind(id).first();
    if (!target) return error("没有找到这份邀请。",404);
  } else if (body.kind==="graduation") {
    if (!Number.isInteger(year) || year<1900 || year>thisYear()+8) return error("请检查毕业年份。");
  } else if ((body.kind && body.kind!=="annual") || year!==thisYear()) {
    return error("请刷新后创建今年的印象簿。");
  }
  // Invitation determines both the year and the occasion, regardless of sender input.
  const graduation=(target?.kind ?? body.kind)==="graduation";
  const bookOwner=graduation?graduate:owner;

  const lookup = () => db.prepare(
    "SELECT "+bookFields+" FROM impression_books WHERE owner_hash=? AND year=?"
  ).bind(bookOwner,target?.year ?? year).first();
  let mine = await lookup();
  const self = mine && mine.id===target?.id;
  const exchange = mine && target && !self && await db.prepare(`
    SELECT EXISTS(SELECT 1 FROM impression_cards WHERE recipient=? AND sender=?) AS sent,
           EXISTS(SELECT 1 FROM impression_cards WHERE sender=? AND recipient=?) AS received
  `).bind(target.id,mine.id,target.id,mine.id).first();
  const allowed = Boolean(target?.open || exchange?.received);
  if (operation==="visit") return send({target,mine,sent:!!exchange?.sent,received:!!exchange?.received,allowed});
  if (body.legacy===true && !exchange?.received) return error("旧簿仅可回填已收到的留言。",403);
  if (self) return error("不能给自己写印象。");
  const first = clean(body.first,180), now = clean(body.now,180);
  const wish=graduation?clean(body.wish,180):"";
  if (operation==="send") {
    if (graduation && body.wish!=null && (typeof body.wish!=="string" || (body.wish.trim() && !wish))) return error("毕业赠言最多 180 字。");
    if (exchange?.sent) return error("你已经写过啦。",409);
    if (!allowed) return error("这本印象簿已暂停接收。",403);
    if (!first || !now) return error("初印象和现印象都要填写，每段最多 180 字。");
  }
  if (!mine) {
    const name = clean(body.name,16);
    if (!name || /[\n\t]/.test(name)) return error("请填写 1 到 16 字的昵称。");
    await db.prepare(`
      INSERT INTO impression_books(id,owner_hash,year,name) VALUES (?,?,?,?)
      ON CONFLICT(owner_hash,year) DO NOTHING
    `).bind(crypto.randomUUID().replaceAll("-",""),bookOwner,target?.year ?? year,name).run();
    mine = await lookup();
  }
  if (operation==="send") {
    const {meta} = await db.prepare(`
      INSERT INTO impression_cards(recipient,sender,first,now,wish)
      SELECT id,?,?,?,? FROM impression_books WHERE id=? AND
        (open=1 OR EXISTS(SELECT 1 FROM impression_cards WHERE sender=? AND recipient=?))
      ON CONFLICT(recipient,sender) DO NOTHING
    `).bind(mine.id,first,now,wish,target.id,target.id,mine.id).run();
    if (!meta.changes) return error("已经写过，或对方已暂停接收。请刷新查看。",409);
  }
  return send({book:mine});
}
