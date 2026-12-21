import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeed,parseTrade,entryOpts,FEED} from '../feed.mjs';
import {startFeed} from '../net.mjs';
import {book,step} from '../strategy.mjs';
import {feedLine} from '../desk.mjs';

// Fake data only. No network.
const mint='A'.repeat(40)+'pump',w='W'.repeat(44),curve='D'.repeat(44);
const sig=n=>String(n).padStart(88,'S');
const tr=(n,m,extra={})=>({sig:sig(n),mint:m,wallet:w,side:'buy',sol:0.5,tokens:1e6,price:5e-7,time:Date.now()-1000,...extra});

test('Q1. watches are re-sent after the Solana link drops and comes back',()=>{
  const socks=[];
  class WS{constructor(u){this.u=u;this.sent=[];this.readyState=0;socks.push(this);}send(m){this.sent.push(JSON.parse(m));}close(){}}
  const f=createFeed(),waits=[];
  const link=startFeed(f,{WS,held:()=>mint,wait:(fn)=>waits.push(fn),rand:()=>0.5});
  const rpc=()=>socks.filter(s=>s.u.includes('solana')).at(-1);
  f.addToken({mint,curve,creator:w});
  rpc().readyState=1;rpc().onopen();
  const subscribed=s=>s.sent.filter(m=>m.method==='logsSubscribe').map(m=>m.params[0].mentions[0]);
  assert.deepEqual(subscribed(rpc()),[mint]);
  rpc().readyState=3;rpc().onclose();
  f.addToken({mint:'B'.repeat(44),curve,creator:w});link.sync();   // new coin while the link is down
  assert.equal(socks.filter(s=>s.u.includes('solana')).length,1,'not reconnected yet');
  waits.shift()();                                                 // reconnect timer fires
  rpc().readyState=1;rpc().onopen();
  assert.ok(subscribed(rpc()).includes(mint),'held coin watched again after reconnect');
  assert.ok(subscribed(rpc()).includes('B'.repeat(44)));
  link.stop();
});

test('Q2. the memory cap never forgets the held coin or a coin that is trading',()=>{
  const f=createFeed({max:{...FEED,maxMints:5,maxSubs:5}});
  const held='H'.repeat(44),hot='T'.repeat(44);
  f.addToken({mint:held,curve,creator:w});f.setHeld(held);
  f.ingest(tr(1,held));
  f.addToken({mint:hot,curve,creator:w});f.ingest(tr(2,hot));
  for(let i=0;i<30;i++)f.addToken({mint:String(i).padStart(2,'0').repeat(22),curve,creator:w});
  assert.equal(f.trades(held).length,1,'held coin and its history kept');
  assert.equal(f.trades(hot).length,1,'trading coin kept');
  assert.ok(f.stats().mints<=5);
});

test('Q3. the quote uses the newest trade by time, and one odd trade cannot move the price',()=>{
  const f=createFeed();f.setSolUsd(100);const now=Date.now();
  f.ingest(tr(1,mint,{time:now-3000,price:5e-7}));
  f.ingest(tr(2,mint,{time:now-2000,price:5e-7}));
  f.ingest(tr(4,mint,{time:now-500,price:5e-7}));
  f.ingest(tr(3,mint,{time:now-1000,price:9e-7}));   // arrived late, one odd print
  const q=f.quote(mint);
  assert.ok(Math.abs(q.priceAt-(now-500))<5,'priceAt is the newest trade, not the last stored');
  assert.ok(Math.abs(q.price-5e-7*100)<1e-12,'middle of the last 3 trades');
});

test('Q4. with the feed off or down a paper bot never buys on an unknown-age price',async()=>{
  assert.deepEqual(entryOpts(false,undefined),{fresh:true,feedDown:true});
  assert.deepEqual(entryOpts(false,{up:false}),{fresh:true,feedDown:true});
  assert.deepEqual(entryOpts(false,{up:true}),{fresh:true,feedDown:false});
  const q=c=>({mint,cap:c,price:c/1e9,buys:20,sells:5,change:12,volume:900,at:Date.now()});
  const b=book(55),opts=entryOpts(false,undefined);
  for(const c of [10000,10500])await step(b,[q(c)],async()=>true,async()=>q(c),()=>true,null,true,opts);
  assert.equal(b.pos,null);
  assert.match(feedLine(null),/no new buys/i);
});

test('Q5. rent and tips paid by the trader are not counted as trade money',()=>{
  const tx=(extra)=>({blockTime:1700000000,transaction:{signatures:[sig(9)],message:{accountKeys:[w,curve]}},
    meta:{err:null,fee:5000,preBalances:[3e9,1e9],postBalances:[3e9-0.5e9-2039280-1e6-5000,1.5e9],
      preTokenBalances:[],postTokenBalances:[{mint,owner:w,uiTokenAmount:{uiAmount:1e6}}],...extra}});
  const withCurve=parseTrade(tx(),mint,curve);
  assert.ok(Math.abs(withCurve.sol-0.5)<1e-9,'curve balance change only: '+withCurve.sol);
  assert.equal(withCurve.approx,false);
  const guess=parseTrade(tx(),mint,null);
  assert.equal(guess.approx,true);assert.ok(guess.sol>0.5,'the fallback is flagged because rent and tip inflate it');
});
