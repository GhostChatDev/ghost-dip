import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {existsSync} from 'node:fs';
import {start,submit,confirm,dropOrder,fresh} from '../usdcdesk.mjs';
import {USDC} from '../usdc.mjs';
import {desk} from '../desk.mjs';
import {createAuth,b58enc} from '../auth.mjs';

const owner='A'.repeat(44),mint='B'.repeat(44),sig='5'.repeat(88);
const order={inputMint:USDC,outputMint:mint,taker:owner,inAmount:'1000000',outAmount:'2500000',slippageBps:100,transaction:'x'.repeat(200),requestId:'r1'};
const jup=async()=>({ok:true,json:async()=>order});
const bal=(m,ui)=>({owner,mint:m,uiTokenAmount:{uiAmount:ui}});
const tx=(usdc,qty)=>({meta:{err:null,fee:5000,preTokenBalances:[bal(USDC,10),bal(mint,0)],postTokenBalances:[bal(USDC,10-usdc),bal(mint,qty)]},transaction:{message:{accountKeys:[owner]}}});
const rpcOk=result=>async()=>({ok:true,json:async()=>({jsonrpc:'2.0',id:1,result})});

test('a USDC buy: prepare, sign once, confirm from the chain receipt, and the daily spend is counted',async()=>{
  const u=fresh({});
  const r=await start(u,{owner,mint,usd:1},'k',jup);
  assert.ok(r.ok);assert.equal(u.open.mint,mint);assert.equal(u.spent,0);
  assert.equal((await start(u,{owner,mint,usd:1},'k',jup)).ok,false,'one order at a time');
  assert.match((await submit(u,{requestId:'other',signed:'a'.repeat(300)},rpcOk(sig))).why,/no matching/);
  assert.match((await submit(u,{requestId:'r1',signed:'short'},rpcOk(sig))).why,/no signed/);
  assert.deepEqual(await submit(u,{requestId:'r1',signed:'a'.repeat(300)},rpcOk(sig)),{ok:true,signature:sig});
  assert.match((await submit(u,{requestId:'r1',signed:'a'.repeat(300)},rpcOk(sig))).why,/already sent/);
  assert.deepEqual(await confirm(u,rpcOk(null)),{ok:true,state:'pending'},'not finalized yet');
  const done=await confirm(u,rpcOk(tx(1,2500)));
  assert.equal(done.state,'done');assert.equal(done.receipt.usdc,1);assert.equal(done.receipt.qty,2500);
  assert.equal(u.spent,1);assert.equal(u.open,null);assert.equal(u.log.length,1);
  assert.match((await start(u,{owner,mint,usd:4.5},'k',jup)).why,/limit a trade/);
  u.spent=4.5;
  assert.match((await start(u,{owner,mint,usd:1},'k',jup)).why,/daily limit/);
  assert.deepEqual(dropOrder(u),{ok:false,why:'no open order'});
});

test('a lost answer is never sent twice, and a swap the chain does not show is not a receipt',async()=>{
  const u=fresh({});
  await start(u,{owner,mint,usd:1},'k',jup);
  const lost=await submit(u,{requestId:'r1',signed:'a'.repeat(300)},async()=>{throw Error('down');});
  assert.equal(lost.ok,false);assert.equal(u.open.signature,undefined);
  assert.match((await submit(u,{requestId:'r1',signed:'a'.repeat(300)},rpcOk(sig))).why,/already sent once/);
  assert.match(dropOrder(u).why,/was sent/);
  const other=fresh({});await start(other,{owner,mint,usd:1},'k',jup);
  await submit(other,{requestId:'r1',signed:'a'.repeat(300)},rpcOk(sig));
  const bad=await confirm(other,rpcOk({...tx(1,2500),transaction:{message:{accountKeys:['C'.repeat(44)]}}}));
  assert.equal(bad.state,'failed');assert.equal(other.spent,0);assert.equal(other.log.length,0);
});

test('an unsigned order is forgotten after five minutes',async()=>{
  const u=fresh({day:new Date().toISOString().slice(0,10),spent:0,open:{mint,usd:1,requestId:'r',at:Date.now()-6*60000}});
  assert.equal(u.open,null);
  assert.equal(fresh({open:{mint,usd:1,requestId:'r',at:Date.now(),signature:sig}}).open.mint,mint,'a sent order stays');
});

test('the desk serves the USDC steps to the owner only',async t=>{
  const pair=generateKeyPairSync('ed25519');
  const me=b58enc(pair.publicKey.export({format:'der',type:'spki'}).subarray(-32));
  const u=fresh({}),calls=[];
  const {server,url}=await desk(0,()=>({cash:55}),()=>{},{auth:createAuth({owner:me}),
    usdc:{owner:me,jupiterKey:'k',state:()=>u,save(){},api:async url=>({ok:true,json:async()=>url.includes('jup.ag')?{...order,taker:me}:sig}),
      view:()=>({owner:true,jupiter:true,limits:{perTrade:1},spent:u.spent,open:null,log:u.log})}});
  t.after(()=>server.close());
  const U=new URL(url),key=U.hash.slice(1);
  const post=(p,body,headers={})=>(p.startsWith('/usdc/')?fetch(U.origin+p,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)}):fetch(U.origin+p,{method:'POST',headers:{'content-type':'application/json',origin:U.origin,...headers},body:JSON.stringify(body)}));
  assert.equal((await post('/usdc/start',{mint,usd:1})).status,403,'no key');
  assert.equal((await post('/usdc/start',{mint,usd:1},{authorization:'Bearer '+key})).status,403,'same-origin check');
  const c=await post('/auth/challenge');
  const nonce=(await c.json()).nonce;
  const token=(await (await post('/auth/login',{address:me,nonce,signature:b58enc(sign(null,Buffer.from('Ghost Dip sign-in\nnonce: '+nonce),pair.privateKey))})).json()).token;
  assert.ok(token);
  const r=await post('/usdc/start',{mint,usd:1},{authorization:'Bearer '+token,origin:U.origin});
  assert.equal(r.status,200);assert.equal((await r.json()).ok,true);
  assert.equal((await post('/usdc/nope',{},{authorization:'Bearer '+token,origin:U.origin})).status,404);
  const has=existsSync(new URL('../assets/vendor/solana-web3.min.js',import.meta.url));
  assert.equal((await fetch(U.origin+'/vendor/solana-web3.min.js')).status,has?200:403,'the page library is served only when it is in assets/vendor');
  assert.equal((await fetch(U.origin+'/vendor/nope.js')).status,403);
  const s=await (await post('/status',{}, {authorization:'Bearer '+token,origin:U.origin})).json();
  assert.equal(s.usdc.limits.perTrade,1);
  assert.equal(calls.length,0);
});
