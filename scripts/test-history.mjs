import assert from "node:assert/strict";
import fs from "node:fs";
import {randomUUID} from "node:crypto";

// Execute the history sync code with a simulated network. No production writes.
const code=fs.readFileSync("src/cloud.js","utf8");
const id=randomUUID(),rows=Array.from({length:105},()=>({attempt_id:randomUUID()}));
let saved=new Map(),pending=rows,fail=true;
const client={from(name){
 assert.equal(name,"flshd_attempts");
 return {
  upsert(batch,options){
   assert(batch.length<=100 && options.ignoreDuplicates);
   if(fail)return {error:new Error("offline")};
   for(const a of batch){
    assert.equal(a.user_id,id);
    saved.set(a.attempt_id,a);
   }
   return {};
  },
  select(){return this},eq(field,owner){assert.equal(field,"user_id");assert.equal(owner,id);return this},
  order(){return this},limit(n){assert.equal(n,50);return {data:rows.slice(0,n)}}
 }
}};
const sync=new Function("client","activeUser","getAttempts","mergeAttempts",code.slice(code.indexOf("async function syncHistory"))+";return syncHistory")(
 client,{id},async()=>pending,async batch=>{pending=pending.filter(a=>!batch.some(b=>a.attempt_id===b.attempt_id))}
);
await assert.rejects(sync(false),/offline/);
assert.equal(pending.length,105);
fail=false;
await sync(true);
assert.equal(saved.size,105);
assert.equal(pending.length,0);
pending=rows;
await sync(true);
assert.equal(saved.size,105);
console.log("OK · 105 intentos, caída de red, reintento y descarga sin duplicar");
