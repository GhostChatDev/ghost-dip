import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeed} from '../feed.mjs';
import {paidStatus,refreshPaid} from '../net.mjs';
import {book} from '../strategy.mjs';
import {report} from '../desk.mjs';

// Fake data only. No network.
const B58='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789';
const coin=i=>(B58[i%57]+B58[Math.floor(i/57)%57]).repeat(22);   // valid base58 44-char fake mints
const curve='D'.repeat(44);
const up={up:true,portal:{up:true},rpc:{up:true},mints:2,lastTradeAt:Date.now()};
let n=0;
const trade=(f,mint,wallet,side,sol,age)=>f.ingest({sig:String(++n).padStart(88,'S'),mint,wallet,side,sol,
  tokens:sol*1e7,price:1e-7,time:Date.now()-age});

test('L1. every coin the feed has seen is listed, with its full address and trader data',()=>{
  const f=createFeed(),m1=coin(1),m2=coin(2),creator=coin(10);
  f.setSolUsd(100);
  f.addToken({mint:m1,curve,creator});f.addToken({mint:m2,curve,creator:null});
  trade(f,m1,coin(20),'buy',1,20000);
  trade(f,m1,coin(20),'buy',5,5000);     // same wallet again: still one buyer
  trade(f,m1,coin(21),'buy',3,4000);
  trade(f,m1,coin(22),'buy',0.5,3000);
  trade(f,m1,creator,'sell',2,1000);     // the creator sold
  trade(f,m1,coin(23),'sell',1,500);
  const list=f.coins();
  assert.equal(list.length,2,'brand-new coins with no trades are listed too');
  const c=list.find(x=>x.mint===m1),idle=list.find(x=>x.mint===m2);
  assert.equal(c.mint,m1);                              // the full 44-character address, not a short form
  assert.equal(c.buyers30,3,'three different buyer wallets in the last 30 s');
  assert.equal(c.buys,4);assert.equal(c.sells,2);
  assert.ok(Math.abs(c.topShare-6/9.5)<1e-9,'top buyer share of the buying: 6 of 9.5 SOL');
  assert.equal(c.creatorSold,true);
  assert.equal(c.cap,10000,'1e-7 SOL per token at $100 = $10k market cap');
  assert.equal(idle.buyers30,0);assert.equal(idle.topShare,null);
  assert.equal(idle.creatorSold,null,'creator unknown: unknown, never "no"');
  assert.equal(idle.cap,null);
  assert.equal(c.paid,'unknown','not checked yet is unknown, never "safe"');
});

test('L2. DEX paid is read from the free orders list: yes, no, or unknown',()=>{
  assert.equal(paidStatus([{type:'tokenProfile',status:'approved'}]),'yes');
  assert.equal(paidStatus([{type:'tokenAd',status:'processing'},{type:'tokenProfile',status:'rejected'}]),'yes','any live paid order counts');
  assert.equal(paidStatus([{type:'tokenProfile',status:'cancelled'}]),'no');
  assert.equal(paidStatus([]),'no');
  assert.equal(paidStatus(null),'unknown');
  assert.equal(paidStatus({error:'rate limited'}),'unknown','a bad answer is unknown, never "no"');
});

test('L3. paid is checked once per coin with a fake fetch; failures stay unknown and are tried again',async()=>{
  const f=createFeed(),m1=coin(1),m2=coin(2),m3=coin(3);
  for(const m of [m1,m2,m3])f.addToken({mint:m,curve,creator:null});
  const calls=[];
  const good=async url=>{calls.push(url);return {ok:true,json:async()=>[{type:'tokenProfile',status:'approved'}]};};
  assert.equal(await refreshPaid(f,[m1,m2],{fetchFn:good,limit:2}),2);
  assert.deepEqual(calls.sort(),['https://api.dexscreener.com/orders/v1/solana/'+m1,'https://api.dexscreener.com/orders/v1/solana/'+m2].sort());
  assert.equal(f.coins().find(c=>c.mint===m1).paid,'yes');
  assert.equal(await refreshPaid(f,[m1,m2],{fetchFn:good,limit:2}),0,'already checked: no second call');
  assert.equal(calls.length,2);
  assert.equal(await refreshPaid(f,[m1],{fetchFn:good,now:()=>Date.now()+11*60000}),1,'checked again after 10 minutes');
  await refreshPaid(f,[m3],{fetchFn:async()=>{throw Error('offline');}});
  assert.equal(f.coins().find(c=>c.mint===m3).paid,'unknown');
  await refreshPaid(f,[m3],{fetchFn:async()=>({ok:false,json:async()=>[]})});
  assert.equal(f.coins().find(c=>c.mint===m3).paid,'unknown','an HTTP error is unknown, never "no"');
  assert.equal(await refreshPaid(f,[m3],{fetchFn:good}),0,'a failed check is not asked again at once');
  assert.equal(await refreshPaid(f,[m3],{fetchFn:good,now:()=>Date.now()+61000}),1,'tried again a minute after the failure');
  assert.equal(f.coins().find(c=>c.mint===m3).paid,'yes');
});

test('L4. the desk carries the live coin list with full addresses, capped at 60 rows',()=>{
  const f=createFeed(),m1=coin(1);
  f.addToken({mint:m1,curve,creator:null});
  const r=report(book(55),[],up,null,f.coins());
  assert.equal(r.liveTotal,1);assert.equal(r.live.length,1);assert.equal(r.live[0].mint,m1);
  assert.equal(report(book(55),[],up).live.length,0,'no feed: empty list, the page still works');
  for(let i=100;i<179;i++)f.addToken({mint:coin(i),curve,creator:null});   // 79 more coins: 80 in all
  const big=report(book(55),[],up,null,f.coins());
  assert.equal(big.liveTotal,80);assert.equal(big.live.length,60);
});
