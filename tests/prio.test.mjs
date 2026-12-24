import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeed,mergeRows,entryOpts,FEED} from '../feed.mjs';
import {book,step} from '../strategy.mjs';
import {report} from '../desk.mjs';

// Fake data only. No network.
const w='W'.repeat(44),curve='D'.repeat(44);
const B58='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789';
const coin=i=>(B58[i%57]+B58[Math.floor(i/57)%57]).repeat(22);   // valid base58 44-char fake mints
const dexRow=(m,cap,extra={})=>({mint:m,cap,price:cap/1e9,native:cap/1e9/100,at:Date.now(),fetchedAt:Date.now(),priceAge:'unknown',
  dex:'pumpfun',liq:9000,buys:22,sells:5,change:5,volume:800,...extra});
const flood=(f,n,from=50)=>{const t=Date.now();while(Date.now()===t);for(let i=0;i<n;i++)f.addToken({mint:coin(from+i),curve,creator:w});}; // brand-new coins, no trades

test('P1. DEX Screener coins priced $6k-$15k get watch slots ahead of 30 brand-new coins',()=>{
  const f=createFeed();
  const rows=[dexRow(coin(1),6000),dexRow(coin(2),9000),dexRow(coin(3),15000),dexRow(coin(4),5999),dexRow(coin(5),15001)];
  assert.equal(f.addDex(rows),3,'only the three coins inside $6k-$15k are added');
  flood(f,30);                                                     // new launches arrive AFTER them
  const subs=f.subs();
  assert.ok(subs.length<=FEED.maxSubs,'12-coin limit holds');
  for(const i of [1,2,3])assert.ok(subs.includes(coin(i)),'priority coin '+i+' is watched');
  assert.ok(!subs.includes(coin(4))&&!subs.includes(coin(5)),'out-of-range coins are not added');
});

test('P2. addToken with prio also beats later brand-new coins, and the held coin still comes first',()=>{
  const f=createFeed(),held=coin(9);
  f.addToken({mint:held,curve,creator:w});f.setHeld(held);
  f.addToken({mint:coin(1),prio:true});
  flood(f,30);
  const subs=f.subs(held);
  assert.equal(subs[0],held);
  assert.ok(subs.includes(coin(1)));
  assert.ok(subs.length<=FEED.maxSubs);
});

test('P3. adding DEX coins is not a feed message: a silent feed still reads as down',()=>{
  const f=createFeed();
  f.setLink('portal',true);f.setLink('rpc',true);
  f.addDex([dexRow(coin(1),9000)]);
  assert.equal(f.status(Date.now()+60000).up,false,'no real message in 60 s: down, even though the loop kept adding coins');
});

test('P4. a priority coin is not forgotten when memory is full of newer coins',()=>{
  const f=createFeed({max:{...FEED,maxMints:6,maxSubs:6}});
  f.addDex([dexRow(coin(1),9000)]);
  flood(f,20);
  assert.ok(f.subs().includes(coin(1)));
});

test('P5. a DEX coin gets a fresh feed price and can then be bought (5 s rule kept)',async()=>{
  const f=createFeed(),m=coin(1);
  f.setSolUsd(100);f.setLink('portal',true);f.setLink('rpc',true);
  f.touch();
  const dex=dexRow(m,9900);
  const b=book(55);
  // first scan: DEX row only, the coin is seen at a lower price
  await step(b,[dex],()=>true,()=>dex,()=>true,null,true,entryOpts(false,f.status()));
  f.addDex([dex]);
  const now=Date.now();
  for(let i=0;i<16;i++)f.ingest({sig:String(i).padStart(88,'S'),mint:m,wallet:w,side:'buy',sol:0.5,tokens:5e6,
    price:i?1e-7:0.95e-7,time:now-2000+i*10});                    // 8 SOL = $800, price 1e-7 SOL => $10k cap
  f.touch();
  const rows=mergeRows(f.quotes(),[dex]);
  assert.equal(rows[0].source,'feed');
  const r=await step(b,rows,()=>true,mint=>f.quote(mint),()=>true,null,true,entryOpts(false,f.status()));
  assert.equal(r,'Buy: rising momentum');
  assert.equal(b.pos.mint,m);
});

test('P6. a priority coin whose price is older than 5 s is still never bought',async()=>{
  const f=createFeed(),m=coin(1);
  f.setSolUsd(100);f.setLink('portal',true);f.setLink('rpc',true);f.touch();
  const b=book(55),dex=dexRow(m,9900);
  await step(b,[dex],()=>true,()=>dex,()=>true,null,true,entryOpts(false,f.status()));
  f.addDex([dex]);
  const old=Date.now()-20000;
  for(let i=0;i<16;i++)f.ingest({sig:String(i).padStart(88,'S'),mint:m,wallet:w,side:'buy',sol:0.5,tokens:5e6,price:i?1e-7:0.95e-7,time:old+i*10});
  const rows=mergeRows(f.quotes(),[dex]);
  const r=await step(b,rows,()=>true,mint=>f.quote(mint),()=>true,null,true,entryOpts(false,f.status()));
  assert.notEqual(r,'Buy: rising momentum');
  assert.equal(b.pos,null);
});

test('P7. the desk counts fresh prices and in-range coins',()=>{
  const now=Date.now();
  const rows=[
    dexRow(coin(1),9000,{priceAt:now-1000,source:'feed'}),       // fresh, in range
    dexRow(coin(2),12000,{priceAt:now-9000,source:'feed'}),      // old, in range
    dexRow(coin(3),30000,{priceAt:now-500,source:'feed'}),       // fresh, out of range
    dexRow(coin(4),10000)                                        // DEX only: age unknown, in range
  ];
  const r=report(book(55),rows,{up:true,portal:{up:true},rpc:{up:true},mints:4,lastTradeAt:now});
  assert.equal(r.picks.total,4);
  assert.equal(r.picks.fresh,2);
  assert.equal(r.picks.inRange,3);
  assert.match(r.picksText,/2 of 4 coins have a fresh price/);
  assert.match(r.picksText,/3 in the \$8k.15k range/);
});

test('P8. the desk says why the best candidate was not bought',()=>{
  const now=Date.now(),up={up:true,portal:{up:true},rpc:{up:true},mints:1,lastTradeAt:now};
  const why=(rows,feed=up,b=book(55))=>report(b,rows,feed).picks.why;
  assert.match(why([dexRow(coin(1),9000)]),/age is unknown/i,'DEX-only price: age unknown');
  assert.match(why([dexRow(coin(1),9000,{priceAt:now-9000})]),/older than 5 s/i);
  assert.match(why([dexRow(coin(1),9000,{priceAt:now-500,buys:4})]),/only 4 buys/i);
  assert.match(why([dexRow(coin(1),30000,{priceAt:now-500})]),/no coin in the \$8k.15k range/i);
  assert.match(why([dexRow(coin(1),9000,{priceAt:now-500})]),/passes the entry rules/i);
  assert.match(why([dexRow(coin(1),9000,{priceAt:now-500})],{up:false,portal:{up:false,why:'x'},rpc:{up:true}}),/feed is down/i);
  assert.match(why([dexRow(coin(1),9000,{priceAt:now-500})],null),/feed is off/i);
  const held=book(55);held.pos={mint:coin(7),time:now,qty:1,price:1,cost:5};
  // The paper book holds up to three coins (the owner's rule), a real book one.
  assert.match(why([dexRow(coin(1),9000,{priceAt:now-500})],up,{...held,mode:'live'}),/holding a coin: no new buys/i);
  assert.doesNotMatch(why([dexRow(coin(1),9000,{priceAt:now-500})],up,held),/no new buys/i);
  held.more=[8,9].map(n=>({...held.pos,mint:coin(n)}));
  assert.match(why([dexRow(coin(1),9000,{priceAt:now-500})],up,held),/holding 3 coins: no new buys/i);
  assert.equal(report(book(55),[dexRow(coin(1),9000,{priceAt:now-500})],up).picks.mint,coin(1));
});
