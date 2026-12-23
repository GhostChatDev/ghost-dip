// A trade the chain lists can still be on its way to the app. These checks cover the short wait in confirmTrades (net.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeed} from '../feed.mjs';
import {confirmTrades} from '../net.mjs';

const A='A'.repeat(44),creator='B'.repeat(44),curve='E'.repeat(44);
const chain=(...list)=>({fetchFn:async()=>({ok:true,json:async()=>({result:list.map(signature=>({signature,err:null}))})})});
const fast={waitMs:20,graceMs:200,sleep:ms=>new Promise(r=>setTimeout(r,ms))};
const buy=(feed,sig,reserve)=>assert.equal(feed.ingest({mint:A,sig,wallet:creator,side:'buy',sol:1,tokens:10,price:0.1,time:Date.now(),reserve}),true);
const fresh=()=>{const feed=createFeed();feed.addToken({mint:A,creator,curve,sig:'born',reserve:1000});return feed;};

test('a trade the chain lists but the app has not received yet is waited for, then confirmed',async()=>{
  const feed=fresh();
  buy(feed,'s1:0',990);
  // The chain already lists s2; the app receives it 60 ms later.
  setTimeout(()=>buy(feed,'s2:0',980),60);
  assert.equal(await confirmTrades(feed,A,{...chain('s2','s1','born'),...fast}),true);
});

test('without the wait the same coin is refused (this is what the old code did)',async()=>{
  const feed=fresh();
  buy(feed,'s1:0',990);
  setTimeout(()=>buy(feed,'s2:0',980),60);
  assert.equal(await confirmTrades(feed,A,{...chain('s2','s1','born'),...fast,graceMs:0}),false);
});

test('two trades that arrive out of order are confirmed once both are in',async()=>{
  const feed=fresh();
  buy(feed,'s2:0',980); // the second trade arrives first: the count does not link yet
  assert.equal(feed.headOf(A),null);
  setTimeout(()=>buy(feed,'s1:0',990),60);
  assert.equal(await confirmTrades(feed,A,{...chain('s2','s1','born'),...fast}),true);
});

test('a trade that never arrives is still refused after the wait',async()=>{
  const feed=fresh();
  buy(feed,'s1:0',990);
  const started=Date.now();
  assert.equal(await confirmTrades(feed,A,{...chain('sale','buyback','s1','born'),...fast}),false);
  assert.ok(Date.now()-started>=180,'it waited before refusing');
});

test('a coin that is fully delivered is confirmed at once, and a bad list is refused',async()=>{
  const feed=fresh();
  buy(feed,'s1:0',990);
  let slept=0;
  const sleep=ms=>{slept++;return new Promise(r=>setTimeout(r,ms));};
  assert.equal(await confirmTrades(feed,A,{...chain('s1','born'),...fast,sleep}),true);
  assert.equal(slept,0);
  assert.equal(await confirmTrades(feed,A,{fetchFn:async()=>({ok:true,json:async()=>({error:{code:429}})})}),false);
  assert.equal(await confirmTrades(feed,A,{fetchFn:async()=>({ok:true,json:async()=>({result:null})})}),false);
});
