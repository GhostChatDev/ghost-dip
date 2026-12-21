import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeed} from '../feed.mjs';
import {inZone,sortZone,loadTraders,followed,MAX_TRADERS} from '../zone.mjs';
import {book} from '../strategy.mjs';
import {report} from '../desk.mjs';

// Fake data only. No network.
const B58='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789';
const coin=i=>(B58[i%57]+B58[Math.floor(i/57)%57]).repeat(22);   // valid base58 44-char fake mints
const now=Date.now();
const c=(cap,age,volSol,extra={})=>({mint:coin(1),cap,lastTrade:now-age,volSol,topBuyers:[],tape:[],...extra});
const up={up:true,portal:{up:true},rpc:{up:true},mints:2,lastTradeAt:now};

test('Z1. the zone is $7k-$15k, traded in the last 60 s, with at least 1 SOL of volume',()=>{
  assert.equal(inZone(c(7000,1000,1),now),true);
  assert.equal(inZone(c(15000,1000,1),now),true);
  assert.equal(inZone(c(6999,1000,1),now),false,'under $7k');
  assert.equal(inZone(c(15001,1000,1),now),false,'over $15k');
  assert.equal(inZone(c(9000,61000,1),now),false,'not moving: last trade 61 s ago');
  assert.equal(inZone(c(9000,1000,0.5),now),false,'no volume');
  assert.equal(inZone(c(null,1000,1),now),false,'no price yet');
  assert.equal(inZone(c(9000,1000,1)),true);
});

test('Z2. the zone list keeps only zone coins, biggest volume first',()=>{
  const list=sortZone([c(9000,1000,2),c(20000,1000,50),c(8000,1000,9),c(9000,90000,4)],now);
  assert.deepEqual(list.map(x=>x.volSol),[9,2]);
});

test('Z3. traders.json is validated: bad addresses are skipped, 20 at most, nothing is invented',()=>{
  const ok=loadTraders(JSON.stringify([{name:'Alice',address:coin(1)},{name:'Bob',address:coin(2)}]));
  assert.deepEqual(ok,{list:[{name:'Alice',address:coin(1)},{name:'Bob',address:coin(2)}],skipped:0,error:null});
  const mixed=loadTraders(JSON.stringify([{name:'Alice',address:coin(1)},{name:'X',address:'not-an-address'},{name:'',address:coin(3)},
    {name:'Dup',address:coin(1)},{name:'Eve',address:coin(5)}]));
  assert.deepEqual(mixed.list.map(t=>t.name),['Alice','Eve']);
  assert.equal(mixed.skipped,3);
  const many=loadTraders(JSON.stringify(Array.from({length:25},(_,i)=>({name:'T'+i,address:coin(i+1)}))));
  assert.equal(many.list.length,MAX_TRADERS);assert.equal(many.skipped,5);
  assert.deepEqual(loadTraders(null),{list:[],skipped:0,error:'no traders.json yet'});
  assert.deepEqual(loadTraders('{oops'),{list:[],skipped:0,error:'traders.json is not valid JSON'});
  assert.match(loadTraders('{"x":1}').error,/must be a list/);
});

test('Z4. a followed wallet is named only when it bought the coin',()=>{
  const traders=[{name:'Alice',address:coin(20)},{name:'Bob',address:coin(21)}];
  const x=c(9000,1000,3,{topBuyers:[{wallet:coin(20),sol:2}],tape:[{side:'buy',wallet:coin(30),sol:1}]});
  assert.deepEqual(followed(x,traders),['Alice']);
  const sold=c(9000,1000,3,{tape:[{side:'sell',wallet:coin(21),sol:2}]});
  assert.deepEqual(followed(sold,traders),[],'a seller is not a follower signal');
  assert.deepEqual(followed(x,[]),[]);
});

test('Z5. the desk carries the volume, the zone list and the followed names',()=>{
  const f=createFeed(),m=coin(1),w=coin(20);f.setSolUsd(100);f.addToken({mint:m,curve:'D'.repeat(44),creator:null});
  for(let i=0;i<16;i++)f.ingest({sig:String(i).padStart(88,'S'),mint:m,wallet:w,side:'buy',sol:0.5,tokens:5e6,price:i?1e-7:0.95e-7,time:now-2000+i*10});
  const list=f.coins();
  assert.ok(Math.abs(list[0].volSol-8)<1e-9,'8 SOL traded in the window');
  const r=report(book(55),[],up,null,list,[{name:'Alice',address:w}]);
  assert.equal(r.zone.length,1);assert.equal(r.zone[0].mint,m);
  assert.deepEqual(r.zone[0].followed,['Alice']);
  assert.deepEqual(report(book(55),[],up).zone,[],'no feed: empty zone, the page still works');
});

test('Z6. a buy-zone coin keeps a watch slot ahead of busier coins outside the zone',()=>{
  const f=createFeed(),mine=coin(1);f.setSolUsd(100);
  let k=0;
  const fill=(mint,n,age)=>{for(let i=0;i<n;i++)f.ingest({sig:String(++k).padStart(88,'S'),mint,wallet:coin(20),side:'buy',sol:0.5,tokens:5e6,
    price:1e-7,time:now-age+i*10});};
  fill(mine,16,15000);                                   // $10k cap, 8 SOL, last trade 15 s ago: inside the zone
  for(let i=2;i<=30;i++){const m=coin(i);f.addToken({mint:m,curve:'D'.repeat(44),creator:null});fill(m,16,2000+i*100);}
  for(let i=2;i<=30;i++){const m=coin(i);for(let j=0;j<4;j++)f.ingest({sig:String(++k).padStart(88,'S'),mint:m,wallet:coin(21),side:'buy',
    sol:1,tokens:5e6,price:5e-7,time:now-3000+j*10});}            // newer trades at $50k cap: active, but outside the zone
  f.addToken({mint:coin(60),curve:'D'.repeat(44),creator:null});
  assert.equal(f.coins().find(c=>c.mint===mine).zone,true);
  const subs=f.subs();
  assert.equal(subs.length,12);
  assert.ok(subs.includes(mine),'zone coin keeps a slot while 29 coins outside the zone fill the rest');
  assert.equal(f.coins().find(c=>c.mint===coin(60)).zone,false,'a coin with no trades is not in the zone');
});

test('Z7. a followed wallet that made a small, older buy is still named (not only the top 3 or the last trades)',()=>{
  const f=createFeed(),m=coin(1),whale=coin(77);f.setSolUsd(100);f.addToken({mint:m,curve:'D'.repeat(44),creator:null});
  let k=0;const buy=(w,sol,age)=>f.ingest({sig:String(++k).padStart(88,'S'),mint:m,wallet:w,side:'buy',sol,tokens:sol*1e7,price:1e-7,time:now-age});
  buy(whale,0.01,290000);                                   // the smallest buy, and the oldest one, 4 min 50 s ago
  for(let i=0;i<20;i++)buy(coin(100+i),5,280000-i*1000);    // 20 bigger, newer buys from other wallets
  const c=f.coins().find(x=>x.mint===m);
  assert.ok(!c.topBuyers.some(b=>b.wallet===whale),'not one of the top 3 buyers');
  assert.ok(!c.tape.some(x=>x.wallet===whale),'not among the last trades shown');
  assert.deepEqual(followed(c,[{name:'Whale',address:whale}]),['Whale'],'still named: it bought inside the 5 minute window');
  assert.ok(c.buyers.includes(whale));
});

test('Z8. the page says the zone starts at $7k but the bot buys only from $8k, and where followed wallets are seen',async t=>{
  const {desk}=await import('../desk.mjs');
  const {server,url}=await desk(0,()=>({cash:55}),()=>{});t.after(()=>server.close());
  const html=await (await fetch(new URL('/',url).href)).text();
  assert.match(html,/buys only from \$8k/,'the gap between the list and the real entry rule is on the page');
  assert.match(html,/only on the coins the bot already watches/,'the limit of wallet watching is on the page');
});
