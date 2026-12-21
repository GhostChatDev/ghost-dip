import test from 'node:test';
import assert from 'node:assert/strict';
import {book,step,exitOnTrade,valid} from '../strategy.mjs';
import {createFeed,backoff,parseNewToken,parseTrade,FEED} from '../feed.mjs';
import {connect,tradeFromSignature} from '../net.mjs';
import {report} from '../desk.mjs';

// Fake data only. No network.
const mint='A'.repeat(40)+'pump',other='C'.repeat(44),w1='W'.repeat(44),w2='V'.repeat(44),curve='D'.repeat(44);
const sig=n=>String(n).padStart(88,'S');
const trade=(n,extra={})=>({sig:sig(n),mint,wallet:w1,side:'buy',sol:0.5,tokens:1e6,price:5e-7,time:Date.now()-1000,...extra});
const quote=(cap=10000,extra={})=>({mint,cap,price:cap/1e9,native:cap/1e9/150,buys:20,sells:5,change:12,volume:900,at:Date.now(),...extra});
const cycle=(b,q,opts)=>step(b,[q],async()=>true,async()=>q,()=>true,null,true,opts);

test('1. backoff grows with each failure and is capped',()=>{
  const d=[0,1,2,3,4,5,9].map(n=>backoff(n,()=>0.5));
  assert.deepEqual(d,[1000,2000,4000,8000,16000,30000,30000]);
});

test('2. a dropped link reconnects with growing waits and resets after a good open',()=>{
  const waits=[],made=[];
  class WS{constructor(u){made.push(this);this.readyState=0;}close(){}}
  const states=[];
  connect({url:'wss://x',WS,wait:(f,d)=>{waits.push(d);f();},rand:()=>0.5,onState:(u,w)=>states.push(u)});
  for(let i=0;i<3;i++)made.at(-1).onclose();
  assert.deepEqual(waits,[1000,2000,4000]);
  made.at(-1).onopen();made.at(-1).onclose();
  assert.equal(waits.at(-1),1000,'after a good open the wait starts again');
  assert.equal(states.at(-1),false);
});

test('3. trades keep time, wallet, side and size; duplicates dropped; memory capped',()=>{
  const f=createFeed({max:{...FEED,maxSigs:5,maxTrades:3,maxMints:2}});
  assert.equal(f.ingest(trade(1,{wallet:w2,side:'sell',sol:1.5})),true);
  assert.equal(f.ingest(trade(1)),false,'same signature');
  const t=f.trades(mint)[0];
  assert.deepEqual([t.wallet,t.side,t.sol,typeof t.time],[w2,'sell',1.5,'number']);
  for(let i=2;i<=8;i++)f.ingest(trade(i));
  assert.equal(f.trades(mint).length,3);
  assert.equal(f.ingest(trade(8)),false,'recent signature still remembered');
  assert.equal(f.ingest(trade(1)),true,'a very old signature was forgotten to cap memory');
  f.ingest(trade(20,{mint:other}));f.ingest(trade(21,{mint:'E'.repeat(44)}));
  assert.ok(f.stats().mints<=2);
  assert.equal(f.ingest(trade(30,{time:Date.now()+60000})),false,'future time rejected');
  assert.equal(f.ingest(trade(31,{price:0})),false);
});

test('4. a trade is read from a transaction: wallet, side, size, time; failures ignored',()=>{
  const tx=(pre,post,err=null)=>({blockTime:1700000000,transaction:{signatures:[sig(9)],message:{accountKeys:[w1,curve]}},
    meta:{err,fee:5000,preBalances:[2e9,0],postBalances:[1.5e9-5000,0],
      preTokenBalances:[{mint,owner:w1,uiTokenAmount:{uiAmount:pre}}],postTokenBalances:[{mint,owner:w1,uiTokenAmount:{uiAmount:post}}]}});
  const b=parseTrade(tx(0,1e6),mint);
  assert.deepEqual([b.wallet,b.side,b.time,b.sig],[w1,'buy',1700000000000,sig(9)]);
  assert.ok(Math.abs(b.sol-0.5)<1e-6&&b.tokens===1e6&&b.price>0);
  const s=parseTrade({...tx(1e6,0),meta:{...tx(1e6,0).meta,preBalances:[1e9,0],postBalances:[1.5e9,0]}},mint);
  assert.equal(s.side,'sell');
  assert.equal(parseTrade(tx(0,1e6,{InstructionError:[0,'x']}),mint),null);
  assert.equal(parseTrade(tx(5,5),mint),null,'no token change is not a trade');
});

test('5. new-token messages are read; junk is not',()=>{
  const m=parseNewToken({txType:'create',mint,bondingCurve:curve,traderPublicKey:w1});
  assert.deepEqual([m.mint,m.curve,m.creator],[mint,curve,w1]);
  assert.equal(parseNewToken({txType:'buy',mint}),null);
  assert.equal(parseNewToken({txType:'create',mint:'bad'}),null);
});

test('6. subscriptions are capped and the held coin comes first',()=>{
  const f=createFeed({max:{...FEED,maxSubs:3,maxMints:50}});
  const mints=[];
  for(let i=0;i<8;i++){const m=String(i).repeat(44);mints.push(m);f.addToken({mint:m,curve:'K'.repeat(44),creator:w1});}
  const s=f.subs(mints[0]);
  assert.equal(s.length,3);assert.equal(s[0],mints[0]);
});

test('7. no buy on a price older than 5 seconds; a fresh one buys',async()=>{
  const old=Date.now()-6000;
  const a=book(55);await cycle(a,quote(),{fresh:true});await cycle(a,quote(10500,{priceAt:old}),{fresh:true});
  assert.equal(a.pos,null,'6 s old price: no buy');
  await cycle(a,quote(10600,{priceAt:undefined}),{fresh:true});assert.equal(a.pos,null,'unknown age: no buy');
  const b=book(55);await cycle(b,quote(),{fresh:true});await cycle(b,quote(10500,{priceAt:Date.now()-2000}),{fresh:true});
  assert.ok(b.pos,'2 s old price: buys');
});

test('8. feed down: no new buys, but a held coin is still sold',async()=>{
  const b=book(55);await cycle(b,quote(),{});await cycle(b,quote(10500),{});assert.ok(b.pos);
  const sells=await cycle(b,quote(36000),{fresh:true,feedDown:true});assert.match(sells,/Sell/);assert.equal(b.pos,null);
  const c=book(55);await cycle(c,quote(),{});
  assert.match(await cycle(c,quote(10500,{priceAt:Date.now()}),{fresh:true,feedDown:true}),/Feed down/);assert.equal(c.pos,null);
});

test('9. exits are checked on a single trade, not on the 15 s loop',async()=>{
  const b=book(55);await cycle(b,quote(),{});await cycle(b,quote(10500),{});
  const p=b.pos;
  assert.equal(await exitOnTrade(b,quote(11000,{mint:other}),()=>true),null,'other coin ignored');
  assert.equal(await exitOnTrade(b,quote(10400),()=>true),null,'nothing to do');
  assert.equal(await exitOnTrade(b,quote(p.price*1e9*0.8),()=>true),'stop');
  assert.equal(b.pos,null);assert.equal(b.log.at(-1).reason,'stop');
  assert.equal(await exitOnTrade(b,quote(36000),()=>true),null,'flat: nothing');
});

test('10. a log notice becomes a stored trade, rate limited, and wakes the exit check',async()=>{
  const f=createFeed();f.setSolUsd(150);
  const woke=[];let calls=0;
  const tx={blockTime:Math.floor(Date.now()/1000),transaction:{signatures:[sig(5)],message:{accountKeys:[w1,curve]}},
    meta:{err:null,fee:5000,preBalances:[2e9],postBalances:[1.5e9-5000],preTokenBalances:[],postTokenBalances:[{mint,owner:w1,uiTokenAmount:{uiAmount:1e6}}]}};
  const ctx={feed:f,fetchFn:async()=>{calls++;return {ok:true,json:async()=>({result:tx})};},onTrade:m=>woke.push(m),take:()=>calls<1};
  await tradeFromSignature(ctx,mint,sig(5));
  assert.equal(f.trades(mint).length,1);assert.deepEqual(woke,[mint]);
  await tradeFromSignature(ctx,mint,sig(5));await tradeFromSignature(ctx,mint,sig(6));
  assert.equal(calls,1,'second lookup refused by the limiter');
  assert.ok(f.quote(mint).priceAt>0);
});

test('11. the desk shows the real price age and says when the feed is down',()=>{
  const f=createFeed();
  assert.equal(f.status().up,false);
  const r=report(book(55),[quote(10000,{priceAt:Date.now()-3000})],f.status());
  assert.ok(r.scan[0].priceAge>=3000&&r.scan[0].priceAge<6000);
  assert.match(r.feedText,/FEED DOWN.*no new buys.*exits/i);
  f.setLink('portal',true,'ok');f.setLink('rpc',true,'ok');f.touch();
  assert.match(report(book(55),[],f.status()).feedText,/FEED BLIND/,'links up but no stored trade: blind, not live');
  f.ingest({sig:'t'.repeat(60),mint,wallet:w1,side:'buy',sol:0.5,tokens:1e6,price:5e-7,time:Date.now()-500});
  assert.match(report(book(55),[],f.status()).feedText,/Feed live/);
  assert.ok(valid(quote()));
});
