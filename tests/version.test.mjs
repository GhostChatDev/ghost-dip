// Solana has a newer kind of transaction (version 1). A server refuses to show one to an app that does not say it can read it. Fake data, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeed} from '../feed.mjs';
import {backfill,tradeFromSignature} from '../net.mjs';
import {b58encode,b58decode,PUMP_ID,TRADE_DISC} from '../pumplogs.mjs';
const id=n=>{const b=Buffer.alloc(32,7);b.writeUInt16BE(n+1,30);return b58encode(b);},MINT=id(1),W=id(2),SIG='5'.repeat(88);
const logs=()=>{const b=Buffer.alloc(113);Buffer.from(TRADE_DISC,'hex').copy(b,0);b58decode(MINT).copy(b,8);b.writeBigUInt64LE(500000000n,40);b.writeBigUInt64LE(1000000000000n,48);b[56]=1;b58decode(W).copy(b,57);b.writeBigInt64LE(BigInt(Math.floor(Date.now()/1000)),89);b.writeBigUInt64LE(1n,97);b.writeBigUInt64LE(1073000000000000n,105);
  return [`Program ${PUMP_ID} invoke [1]`,'Program data: '+b.toString('base64'),`Program ${PUMP_ID} success`];};
// What the real server answers for a version 1 transaction, seen on 25 Dec 2026.
const server=tx=>async(u,o)=>{const p=JSON.parse(o.body).params[1];return {ok:true,status:200,json:async()=>p.maxSupportedTransactionVersion>=1?{jsonrpc:'2.0',id:1,result:tx}:{jsonrpc:'2.0',id:1,error:{code:-32015,message:'Transaction version (1) is not supported by the requesting client.'}}};};
const feed=()=>{const f=createFeed();f.addToken({mint:MINT,creator:id(3),reserve:1e9});return f;};
test('N1. a missed trade in a version 1 transaction is read from the chain',async()=>{
  const f=feed();assert.equal(await backfill(f,MINT,[SIG],{fetchFn:server({version:1,meta:{err:null,logMessages:logs()}})}),1);assert.equal(f.trades(MINT).length,1);
});
test('N2. the same when one trade is looked up by its signature',async()=>{
  const f=feed(),sec=Math.floor(Date.now()/1000),tx={version:1,blockTime:sec,transaction:{signatures:[SIG],message:{accountKeys:[W,id(9)]}},meta:{err:null,fee:5000,preBalances:[2e9,1e9],postBalances:[1.5e9-5000,1.5e9],preTokenBalances:[],postTokenBalances:[{mint:MINT,owner:W,uiTokenAmount:{uiAmount:1e6}}],logMessages:logs()}};
  assert.equal(await tradeFromSignature({feed:f,fetchFn:server(tx),limiter:{take:()=>true}},MINT,SIG),true);
});
