// A sign-in request can come from anyone on the internet. Whatever it holds, the answer is "no" and the worker keeps running.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {desk} from '../desk.mjs';
import {createAuth,b58enc} from '../auth.mjs';

const pair=generateKeyPairSync('ed25519'),owner=b58enc(pair.publicKey.export({format:'der',type:'spki'}).subarray(-32));
const good=auth=>{const c=auth.challenge();return {address:owner,nonce:c.nonce,signature:b58enc(sign(null,Buffer.from(c.message),pair.privateKey))};};
const odd=['é','ß','界','😀','\u0000','\ud800','a','0'];
test('K1. a nonce of any shape is refused without an error',()=>{
  const auth=createAuth({owner}),[exp,rnd]=auth.challenge().nonce.split('.');
  for(const c of odd)for(const n of [1,8,15,16,31,32,33,64])for(const nonce of [`${exp}.${rnd}.${c.repeat(n)}`,`9999999999999.a.${c.repeat(n)}`,`${exp}.${c.repeat(n)}.${c.repeat(n)}`,c.repeat(n)])
    assert.equal(auth.login({address:owner,nonce,signature:'x'}),null);
  for(const nonce of [undefined,null,5,{},[],'..','.','']) assert.equal(auth.login({address:owner,nonce,signature:'x'}),null);
  assert.match(auth.login(good(auth)),/^[0-9a-f]{64}$/,'the owner still gets in');
});
test('K2. the server answers such requests and stays up, on the hosted site and on your own machine',async t=>{
  for(const hosted of [true,false]){
    const auth=createAuth({owner}),{server,url}=await desk(0,()=>({cash:55}),()=>{},{hosted,adminKey:'test-admin-key-0123456789abcdef',auth});
    t.after(()=>server.close());
    const u=new URL(url),post=(p,body)=>fetch(u.origin+p,{method:'POST',headers:{'Content-Type':'application/json',Origin:u.origin},body,signal:AbortSignal.timeout(3000)});
    for(const c of odd)assert.equal((await post('/auth/login',JSON.stringify({address:owner,nonce:'9999999999999.a.'+c.repeat(32),signature:c.repeat(9)}))).status,403);
    for(const body of ['5','null','[]','"x"','{','{"address":{}}'])assert.equal((await post('/auth/login',body)).status,403,body);
    assert.equal((await post('/auth/login',JSON.stringify(good(auth)))).status,200);
  }
});
test('K3. an error inside one request gives that request a 500 and never stops the worker',async t=>{
  const auth={...createAuth({owner}),login(){throw Error('unexpected');}};
  const {server,url}=await desk(0,()=>({cash:55}),()=>{},{hosted:true,adminKey:'test-admin-key-0123456789abcdef',auth});t.after(()=>server.close());
  const o=new URL(url).origin;
  assert.equal((await fetch(o+'/auth/login',{method:'POST',body:'{}',signal:AbortSignal.timeout(3000)})).status,500);
  assert.equal((await fetch(o+'/health')).status,200);
});
test('K4. the answer to a refused sign-in says whether a usable owner address is set, and nothing more',async t=>{
  for(const [value,ownerSet] of [[owner,true],[undefined,false],['',false],['   ',false],[' '+owner+'\n',false],['not an address',false]]){
    const auth=createAuth({owner:value}),{server,url}=await desk(0,()=>({cash:55}),()=>{},{hosted:true,adminKey:'test-admin-key-0123456789abcdef',auth});t.after(()=>server.close());
    const r=await fetch(new URL(url).origin+'/auth/login',{method:'POST',body:JSON.stringify({address:'x'})});
    assert.equal(r.status,403);assert.deepEqual(await r.json(),{ownerSet},JSON.stringify(value));
  }
});
test('K5. when the answer cannot be built, the status is 500 and never an empty "ok"',async t=>{
  const ADMIN='test-admin-key-0123456789abcdef';
  for(const hosted of [true,false]){
    let broken=false;const no=()=>{if(broken)throw Error('unexpected');return {cash:55};};
    const {server,url}=await desk(0,no,()=>{},{hosted,adminKey:ADMIN,auth:createAuth({owner}),portfolio:no});t.after(()=>server.close());broken=true;
    const u=new URL(url),headers={Authorization:'Bearer '+(hosted?ADMIN:u.hash.slice(1)),Origin:u.origin};
    for(const [method,path] of [['POST','/status'],['POST','/start'],['GET','/portfolio']])assert.equal((await fetch(u.origin+path,{method,headers})).status,500,(hosted?'hosted ':'local ')+path);
    broken=false;assert.equal((await fetch(u.origin+'/status',{method:'POST',headers})).status,200);
  }
});
