// A trade the app never received (the socket was down, or the coin was subscribed to late) is read from the chain.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeed} from '../feed.mjs';
import {confirmTrades,BACKFILL_MAX} from '../net.mjs';
import {safety} from '../safety.mjs';
import {b58decode,PUMP_ID,TRADE_DISC} from '../pumplogs.mjs';

const A='A'.repeat(44),creator='B'.repeat(44),curve='E'.repeat(44);
const notice=(sig,reserve,buy=true)=>{ // one Pump trade event in a transaction's logs, like the chain prints it
  const b=Buffer.alloc(113);Buffer.from(TRADE_DISC,'hex').copy(b);b58decode(A).copy(b,8);b58decode(creator).copy(b,57);
  b.writeBigUInt64LE(1000000000n,40);b.writeBigUInt64LE(10000000n,48);b[56]=buy?1:0;
  b.writeBigInt64LE(BigInt(Math.floor(Date.now()/1000)),89);b.writeBigUInt64LE(BigInt(reserve*1e6),105);
  const logs=[`Program ${PUMP_ID} invoke [1]`,'Program data: '+b.toString('base64'),`Program ${PUMP_ID} success`];
  return {signature:sig,err:null,meta:{logMessages:logs}};
};
// One fake chain: the signature list for the curve, and one transaction per signature (empty logs when unknown).
function makeChain(list,txs){
  return async(_url,init)=>{
    const body=JSON.parse(init.body),sig=body.method==='getTransaction'?body.params[0]:null;
    return {ok:true,json:async()=>({result:sig?txs[sig]??{meta:{logMessages:[]}}:list})};
  };
}
const fast={waitMs:20,graceMs:60,sleep:ms=>new Promise(r=>setTimeout(r,ms))};
const list=['s2','s1','born'].map(signature=>({signature,err:null}));
const fresh=()=>{
  const feed=createFeed();feed.addToken({mint:A,creator,curve,sig:'born',reserve:1000});
  assert.equal(feed.ingest({mint:A,sig:'s1:0',wallet:creator,side:'buy',sol:1,tokens:10,price:0.1,time:Date.now(),reserve:990}),true);
  return feed;
};

test('a trade the app missed is read from the chain, and the coin is then confirmed',async()=>{
  const feed=fresh();
  // Before: the app's own count links (1000 -> 990), so only the chain list shows that a trade is missing.
  assert.equal(feed.sawTx(A,'s2'),false,'before: the app has not seen the trade the chain lists');
  assert.equal(await confirmTrades(feed,A,{fetchFn:makeChain(list,{s2:notice('s2',980)}),...fast}),true);
  assert.equal(feed.sawTx(A,'s2'),true,'the missed trade is now in the app');
  assert.equal(feed.safetyOf(A).creatorSold,false);
});

test('without the chain read the same coin is refused (this is what the old code did)',async()=>{
  assert.equal(await confirmTrades(fresh(),A,{fetchFn:makeChain(list),...fast,backfillMax:0}),false);
});

test('a creator sale the app missed is read too, and the coin is still refused',async()=>{
  const feed=fresh();
  assert.equal(await confirmTrades(feed,A,{fetchFn:makeChain(list,{s2:notice('s2',1000,false)}),...fast}),true,'the chain now lists nothing missing');
  assert.deepEqual(safety(feed.safetyOf(A)),{ok:false,why:'creator sold'});
});

test('a chain read that fails, or a transaction that is not a trade of the coin, leaves it unconfirmed',async()=>{
  assert.equal(await confirmTrades(fresh(),A,{fetchFn:async()=>({ok:false}),...fast}),false);
  assert.equal(await confirmTrades(fresh(),A,{fetchFn:async()=>{throw Error('offline');},...fast}),false);
  assert.equal(await confirmTrades(fresh(),A,{fetchFn:makeChain(list),...fast}),false,'the transaction has no trade event');
});

test('more missing transactions than the limit are refused without a chain read',async()=>{
  let calls=0;
  const many=['s10','s9','s8','s7','s6','s5','s4','s3','s2','s1','born'].map(signature=>({signature,err:null}));
  const fetchFn=async()=>{calls++;return {ok:true,json:async()=>({result:many})};};
  assert.equal(await confirmTrades(fresh(),A,{fetchFn,...fast}),false);
  assert.equal(calls,1,'only the signature list was asked for');
  assert.equal(BACKFILL_MAX,8);
});
