// Offline voucher issuance. Only the hashed SQL belongs in the database.
import {randomBytes,createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
const [count,output]=process.argv.slice(2);
const n=Number(count);
if(!output || !Number.isInteger(n) || n<1 || n>500) throw Error("用法：node issue-eve.mjs 数量 新的私密目录");
const dir=resolve(output);
mkdirSync(dir,{mode:0o700});
const codes=Array.from({length:n},()=>"EVE-"+randomBytes(10).toString("hex").toUpperCase());
const hashes=codes.map(code=>createHash("sha256").update("eve:"+code).digest("hex"));
writeFileSync(resolve(dir,"codes.txt"),codes.join("\n")+"\n",{mode:0o600,flag:"wx"});
writeFileSync(resolve(dir,"import.sql"),hashes.map(h=>"INSERT INTO eve_codes(digest) VALUES('"+h+"');").join("\n")+"\n",{mode:0o600,flag:"wx"});
console.log("已在指定目录生成 "+n+" 个兑换码和哈希导入文件。请勿将原码存放在网站目录。");
