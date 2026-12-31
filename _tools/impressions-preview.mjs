// Loopback-only sandbox. Production credentials and resources are never used.
import { createServer } from 'node:http';
import { readFileSync,readdirSync,existsSync,mkdirSync } from 'node:fs';
import { extname } from 'node:path';
import { store } from '../_tests/store.mjs';
import api from '../worker.js';
import account from '../_christmas/worker.mjs';
const site=new URL('../',import.meta.url);
const state=new URL('.wrangler/impression-demo/',site);
mkdirSync(state,{recursive:true});
const dir=new URL('_christmas/migrations/',site);
const quota={limit:()=>({success:true})};
const origin='http://127.0.0.1:8036';
const allowed='http://127.0.0.1:8000';
const filename=new URL('accounts.db',state);
const postal={
  DB:store(existsSync(filename)?[]:readdirSync(dir).filter(f=>f.endsWith('.sql')).sort().map(f=>new URL(f,dir)),filename),
  SITE_ORIGIN:allowed,VISITS:quota,WRITES:quota
};
const env={DB:store([new URL('schema.sql',site)],new URL('books.db',state)),SITE_ORIGIN:allowed,
  ACCOUNTS:{fetch:r=>account.fetch(r,postal)}};
if (!env.DB.prepare("SELECT 1 FROM pragma_table_info('impression_cards') WHERE name='wish'").first()) {
  env.DB.prepare("ALTER TABLE impression_cards ADD COLUMN wish TEXT NOT NULL DEFAULT ''").run();
}
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg',
  '.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
createServer(async (req,res)=>{
  res.setHeader('Cache-Control','no-store');
  try {
    if(req.headers.host!==new URL(origin).host || (req.headers.origin && req.headers.origin!==origin)) throw Error();
    let path=new URL(req.url,origin).pathname;
    if(path==='/api' || path.startsWith('/christmas-api/account') || path==='/christmas-api/alerts'){
      if(req.method==='POST' && req.headers.origin!==origin) throw Error();
      let body='';
      req.setEncoding('utf8');
      for await (const chunk of req) {body+=chunk;if(body.length>60000)throw Error();}
      const headers={Origin:allowed,'Content-Type':'application/json'};
      if(req.headers.authorization)headers.Authorization=req.headers.authorization;
      const request=new Request(origin+path,{method:req.method,headers,body:body||undefined});
      if(path==='/api' && !['impressions','questionBox'].includes(JSON.parse(body).action))throw Error();
      const response=path==='/api'?await api.fetch(request,env):await account.fetch(request,postal);
      res.writeHead(response.status,{'Content-Type':'application/json'});
      return res.end(await response.text());
    }
    if(path==='/impressions'){res.writeHead(302,{Location:path+'/'});return res.end();}
    if(path.endsWith('/'))path+='index.html';
    const type=types[extname(path)];
    if(!type || !/^\/[a-z0-9][a-z0-9_./-]*$/i.test(path) || path.includes('..') || path==='/worker.js') throw Error();
    let file=readFileSync(new URL(path.slice(1),site));
    if(type.startsWith('text/'))file=file.toString().replaceAll('http://127.0.0.1:8788',origin+'/api')
      .replaceAll('http://127.0.0.1:8787',origin);
    res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});
    res.end(file);
  } catch {res.writeHead(404);res.end();}
}).listen(8036,'127.0.0.1',()=>console.log(origin+'/impressions/'));
