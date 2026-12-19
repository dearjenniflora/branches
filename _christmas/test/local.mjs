import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync,statSync} from "node:fs";
import {createServer} from "node:http";
import {fileURLToPath} from "node:url";
import {resolve,extname} from "node:path";
import {createHash} from "node:crypto";
import worker from "../worker.mjs";

const root=fileURLToPath(new URL("../../",import.meta.url));
const digest=s=>createHash("sha256").update("eve:"+s).digest("hex");
export function runtime() {
  const db=new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  const path=root+"_christmas/migrations/";
  for (const file of readdirSync(path).filter(x=>x.endsWith(".sql")).sort()) db.exec(readFileSync(path+file,"utf8"));
  for (const code of ["EVE-DEMO","EVE-GIFT"]) db.prepare("INSERT INTO eve_codes(digest) VALUES(?)").run(digest(code));
  const DB={
    prepare(sql) {
      const stmt=db.prepare(sql);
      let args=[];
      return {
        bind(...a){args=a; return this;},
        first(){return stmt.get(...args);},
        all(){return {results:stmt.all(...args)};},
        run(){return stmt.columns().length ? this.all() : {meta:stmt.run(...args)};}
      };
    },
    batch(stmts) {
      db.exec("BEGIN");
      try {const out=stmts.map(s=>s.run());db.exec("COMMIT");return out;}
      catch(e){db.exec("ROLLBACK");throw e;}
    }
  };
  const limit={limit:()=>({success:true})};
  const bucket=new Map();
  const PHOTOS={put:(k,body)=>bucket.set(k,{body}),get:k=>bucket.get(k),delete:k=>bucket.delete(k)};
  return {DB,PHOTOS,SITE_ORIGIN:"http://127.0.0.1:4173",EVE_DEMO:"1",WRITES:limit,VISITS:limit,PHOTO_UPLOADS:limit};
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const env=runtime();
  const types={".js":"text/javascript",".css":"text/css",".html":"text/html",".woff2":"font/woff2",".jpg":"image/jpeg",
    ".svg":"image/svg+xml",".webp":"image/webp",".png":"image/png",".mp4":"video/mp4"};
  createServer((req,res)=>{
    try {
      const path=new URL(req.url,env.SITE_ORIGIN).pathname;
      if (path==="/") {res.writeHead(302,{Location:"/christmas/?eve=1"});return res.end();}
      const file=resolve(root,"."+path+(path.endsWith("/")?"index.html":""));
      if (!["christmas/","wish-tree/"].some(dir=>file.startsWith(root+dir)) ||
          !types[extname(file)] || !statSync(file).isFile()) throw Error();
      res.setHeader("Content-Type",types[extname(file)]+"; charset=utf-8");
      if (path==="/christmas/client.js") {
        return res.end(readFileSync(file,"utf8").replace("127.0.0.1:8787","127.0.0.1:14173"));
      }
      res.end(readFileSync(file));
    } catch { res.writeHead(404);res.end(); }
  }).listen(4173,"127.0.0.1");
  createServer(async(req,res)=>{
    const options={method:req.method,headers:req.headers};
    if (req.method==="POST") {options.body=req;options.duplex="half";}
    const response=await worker.fetch(new Request("http://127.0.0.1:14173"+req.url,options),env);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  }).listen(14173,"127.0.0.1");
  console.log("圣诞邮局 · 本地体验  http://127.0.0.1:4173/christmas/?eve=1  兑换码 EVE-DEMO");
}
