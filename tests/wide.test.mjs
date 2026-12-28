// The rule test: a second paper account with the owner's new rules, beside the first one. Paper only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as S from '../strategy.mjs';
import {scanBoth,sellPass,exitFromTrade,shadowBook} from '../engine.mjs';
import {WIDE,TRADERS,GOAL,createWide,wideView} from '../wide.mjs';
import {otherCoins} from '../testbooks.mjs';
import {paperMoney} from '../portfolio.mjs';
import {createRadar} from '../radar.mjs';
import {createFeed} from '../feed.mjs';
import {startFeed} from '../net.mjs';
import {jupiter} from '../setup.mjs';
import {watchView} from '../watch.mjs';
import {heldMints,heldOf} from '../held.mjs';
import {b58encode} from '../pumplogs.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),id=n=>b58encode(Buffer.alloc(32,n)),[A,B,C]=[1,2,3].map(id);
const row=(mint,price)=>({mint,cap:price*1e9,price,native:price/100,at:Date.now(),priceAt:Date.now(),source:'feed',buys:30,sells:5,change:20,volume:4000});
const market=(px,people={})=>({px,people,quotes(){return Object.entries(px).map(([m,p])=>row(m,p));},quote:m=>px[m]?row(m,px[m]):null,coins:()=>[],births:()=>new Map(),
  trades:m=>Array.from({length:people[m]??25},(_,i)=>({time:Date.now(),side:i%4?'buy':'sell',wallet:m+i})),safetyOf:()=>({creatorSold:false,buyers30:20,topShare:.1}),status:()=>({up:true,solUsd:100}),traders:m=>people[m]??25});
const make=(px,people,over={})=>{const f=market(px,people),state={paper:S.book(100),ai:{log:[]}};const wide=createWide({state,market:f});
  const go=async(k=1.01,o={})=>{for(const m of Object.keys(px))px[m]*=k;const r=await scanBoth({b:state.paper,rules:S.PAPER,feed:f,dex:[],feedUp:true,paperSafety:true,wide,...over,...o});await (o.wide??wide).job;return r;};return {f,state,wide,go,b:state.wide.book};};

test('W1. the new rules are the owner\'s; everything else is as the first paper account; real money and the first account are untouched',()=>{
  const {capMin,capMax,takeProfitPct,stopLossPct,dayLossUsd,dayGainUsd,timeMs,exitCap,stake,stakePct,hold,tp2Pct,splitOver,minBuy,chase,smallFair,pauseAfterStops,...rest}=WIDE,{capMin:a,capMax:b,takeProfitPct:c,stopLossPct:d,timeMs:e,exitCap:g,stake:h,stakePct:i,hold:j,...paper}=S.PAPER;
  assert.deepEqual([stake,stakePct,hold,dayGainUsd,h,i,j],[61,1,2,1220,5,.1,3]);assert.deepEqual([tp2Pct,splitOver,minBuy,chase],[16,60000,61,true]);assert.equal(smallFair,.93);assert.equal(pauseAfterStops,3);
  assert.deepEqual([capMin,capMax,takeProfitPct,stopLossPct,TRADERS],[5000,1000000,8,8,20]);assert.deepEqual(rest,paper);assert.deepEqual([a,b,c,d],[8000,15000,20,8]);assert.deepEqual([dayLossUsd,timeMs,e,g],[61,300000,600000,35000]);assert.ok(exitCap>1e8);
  assert.ok(Object.isFrozen(WIDE));assert.ok(!('dayLossUsd' in S.RULES)&&!('dayLossUsd' in S.PAPER));
});
test('W2. it buys coins the first account does not, with its own money, and the first account stays as it was',async()=>{
  const m=make({[A]:9e-5,[B]:9e-6},{[B]:19});await m.go();for(let i=0;i<4;i++)await m.go(); // B is in both sizes now: 19 traders keep this account out of it
  assert.deepEqual(heldMints(m.b),[A]);assert.deepEqual(heldMints(m.state.paper),[B]);
  const alone=make({[A]:9e-5,[B]:9e-6});await alone.go(1.01,{wide:null});for(let i=0;i<4;i++)await alone.go(1.01,{wide:null});assert.equal(alone.state.paper.cash,m.state.paper.cash);
  assert.ok(Math.abs(m.b.cash-100+heldOf(m.b).reduce((n,p)=>n+p.cost,0))<1e-9);
});
test('W3. fewer than 20 different traders: no buy, and the next coin is tried',async()=>{
  const m=make({[A]:9e-5,[B]:9.5e-5},{[A]:19,[B]:20});await m.go();for(let i=0;i<4;i++)await m.go();assert.deepEqual(heldMints(m.b),[B]);
  m.f.traders=()=>null;assert.match(m.wide.no(A),/different traders/,'not known is not enough');
});
test('W4. it sells at +8% or -8%, not at +7% or -7%, also between two scans',async()=>{
  const m=make({[A]:9e-5});await m.go();await m.go();const p=m.b.pos.price,at=async k=>{m.f.px[A]=p*k;return exitFromTrade(m.b,m.f,A,()=>true,WIDE,true);};
  assert.equal(await at(1.07),null);assert.equal(await at(.931),null);assert.equal(await at(1.081),'TP1','a coin over $60k: half at +8%');assert.ok(m.b.pos.half);assert.equal(await at(1.161),'profit','the rest at +16%');assert.equal(m.b.pos,null);
  const n=make({[A]:9e-5});await n.go();await n.go();n.f.px[A]=n.b.pos.price*.915;await sellPass({b:n.state.paper,tests:[n.wide],feed:n.f,feedUp:true,rules:S.PAPER});assert.equal(n.b.pos,null);assert.equal(n.b.log.at(-1).reason,'stop');
});
test('W5. it asks for a price at most once in 15 seconds, only when nobody else needs Jupiter, and a coin that failed waits longer',async()=>{
  const real=Date.now;let t=real();Date.now=()=>t;try{
    const asked=[],m=make({[A]:9e-5,[B]:9.1e-5},{},{});let calm=false;m.wide=createWide({state:m.state,market:m.f,calm:()=>calm,quotes:async q=>{asked.push([q.mint,t]);return q.mint===A?null:{buy:{price:q.price},sell:{price:q.price*.98}};}});
    const go=async()=>{t+=5000;await m.go(1.005,{wide:m.wide,quotesFor:async()=>{throw Error('the first account has its own questions');}});};
    for(let i=0;i<4;i++)await go();assert.equal(asked.length,0);calm=true;for(let i=0;i<12;i++)await go();
    assert.ok(asked.length>=2);for(let i=1;i<asked.length;i++)assert.ok(asked[i][1]-asked[i-1][1]>=15000);assert.ok(heldMints(m.wide.book).includes(B));
  }finally{Date.now=real;}
});
test('W5b. a scan of the first account never waits for the new one, and only one look of the new one runs at a time',async()=>{
  let n=0,free;const m=make({[A]:9e-5});m.wide=createWide({state:m.state,market:m.f,quotes:()=>{n++;return new Promise(r=>{free=r;});}});
  const go=()=>{m.f.px[A]*=1.01;return scanBoth({b:m.state.paper,rules:S.PAPER,feed:m.f,dex:[],feedUp:true,paperSafety:true,wide:m.wide});};
  await go();await m.wide.job;await go();await new Promise(r=>setTimeout(r,5));assert.equal(n,1);assert.ok(m.wide.job);await go();await go();assert.equal(n,1);free({buy:{price:m.f.px[A]},sell:{price:m.f.px[A]}});await m.wide.job;assert.equal(m.wide.job,null);
});
test('W6. its own daily loss limit; the first account keeps its $2',async()=>{
  const m=make({[A]:9e-5,[B]:9e-6});m.b.daily=-60;m.state.paper.daily=-2.5;await m.go();await m.go();assert.equal(heldOf(m.b).length,1);assert.equal(heldOf(m.state.paper).length,0);
  const n=make({[A]:9e-5,[B]:9e-6});n.b.daily=-61;await n.go();await n.go();assert.equal(heldOf(n.b).length,0);assert.equal(heldOf(n.state.paper).length,1);
});
test('W7. a fault in the new account never stops the first one',async()=>{
  const m=make({[B]:9e-6});m.wide.no=()=>{throw Error('x');};await m.go();await m.go();assert.equal(heldOf(m.state.paper).length,1);
});
test('W8. it is kept over a restart, its coins keep a live price, and money added to the account comes here too',()=>{
  const m=make({[A]:9e-5}),before=m.b;createWide({state:m.state,market:m.f});assert.equal(m.state.wide.book,before);
  before.pos={mint:C,cost:5,price:1,qty:5,time:1};assert.ok(!otherCoins(m.state).includes(C),'market.mjs has its price: it takes no place on the live link of the first account');
  const s={paper:S.book(55),ai:{log:[]}};createWide({state:s,market:null});paperMoney(s,100);assert.equal(s.wide.book.cash,100);
});
test('W9. the coin finder watches the wider sizes only on places that are free, and counts the coins as before',async()=>{
  const T=Date.now(),f=createFeed();let t=T;const caps={};for(let i=1;i<=30;i++){f.addToken({mint:id(i),creator:id(99),reserve:1e9,bought:0});caps[id(i)]=i<=14?9000:5500;}
  // 5,500 is already near the old range, 4,500 and 18,000 are new.
  for(let i=15;i<=30;i++)caps[id(i)]=i%2?4500:18000;
  const r=over=>createRadar({feed:f,now:()=>t,count:{},api:async()=>({ok:true,status:200,json:async()=>Object.entries(caps).map(([m,cap])=>({id:m,dev:id(99),mcap:cap,circSupply:1e9,updatedAt:new Date(t).toISOString(),stats5m:{numBuys:40,numSells:5,numTraders:33},audit:{devBalancePercentage:0}}))}),...over});
  const a=r({}),b=r({also:{capMin:4000,capMax:20000}});await a.round();await b.round();assert.equal(a.hot().length,14);assert.deepEqual(b.hot(),a.hot());assert.deepEqual(a.spare(),[]);assert.equal(b.spare().length,6);assert.ok(b.spare().every(m=>caps[m]!==9000));
  assert.equal(b.traders(id(20)),33);assert.equal(b.traders(A+'x'),null);t+=61000;assert.equal(b.traders(id(20)),null,'an old number is no number');
});
test('W10. the desk compares both accounts from the same day and calls nothing better before 200 trades each',()=>{
  const T=Date.now()-1e6,log=(n,back)=>Array.from({length:n},(_,i)=>{const b={mode:'paper',side:'buy',mint:id(1+i%200),time:T+i*100,qty:1,price:5,fee:0,reason:'x'};return [b,{...b,side:'sell',time:b.time+50,price:back+(i%2?.2:-.2),reason:'profit'}];}).flat();
  const st=(a,b)=>({paper:{...S.book(100),log:[...log(1,9).map(f=>({...f,time:f.time-1e6})),...log(a,4.9)]},wide:{since:T,book:{...S.book(100),log:log(b,5.5)}}});
  let v=wideView(st(3,4));assert.deepEqual([v.now.closed,v.next.closed],[3,4]);assert.match(v.say,/Too early.*3 of 200.*4 of 200/);assert.equal(v.goal,GOAL);
  assert.match(wideView(st(200,200)).say,/new rules did clearly better/);assert.ok(v.rows.length<=5);assert.match(wideView(st(200,200)).say,/profit/);
  const l=st(200,200);[l.paper.log,l.wide.book.log]=[l.wide.book.log,l.paper.log];assert.match(wideView(l).say,/clearly worse/);
});
test('W11. never for real money, never for a visitor, and it does not count for the lock on real money',()=>{
  const r=src('runner.mjs');assert.match(r,/wide:live\|\|botOn\?null:wideView\(state\)/);assert.match(r,/realGate\(state,/);assert.doesNotMatch(src('wide.mjs'),/wallet\.mjs|usdcbot|botkey/);
  assert.ok(!JSON.stringify(watchView({mode:'paper',running:true,wide:{secret:1}})).includes('secret'));
  assert.ok(!/state\.wide|wide\.mjs/.test(src('usdcbot.mjs')+src('strategy.mjs')));
});
test('W12. the new account costs the coin finder no question about another coin: its coins only fill empty room',async()=>{
  const real=Date.now,T=real(),run=async also=>{let t=T;Date.now=()=>t;const f=createFeed();const asks=[];for(let i=1;i<=120;i++)f.addToken({mint:id(i),creator:id(200),reserve:1e9,bought:0});
    const r=createRadar({feed:f,now:()=>t,also,api:async u=>{const l=decodeURIComponent(String(u).split('query=')[1]).split(',');asks.push(l.filter(m=>m!==id(5)));return {ok:true,status:200,json:async()=>l.map(m=>({id:m,dev:id(200),mcap:m===id(5)?4500:2500,circSupply:1e9,updatedAt:new Date(t).toISOString(),stats5m:{numBuys:40,numSells:5},audit:{devBalancePercentage:0}}))};}});
    for(let i=0;i<120;i++){t+=4000;await r.round();}return asks.flat().length;};
  try{const w=await run({capMin:4000,capMax:20000}),o=await run(null);assert.ok(w>=o,w+' against '+o);}finally{Date.now=real;}
});
test('W13. its coins stand on the extra places of the live link, never on one of the first account',async()=>{
  const f=createFeed();f.capSubs(()=>24);const seen=[];class WS{constructor(u){this.u=u;this.readyState=1;setTimeout(()=>this.onopen?.(),1);}send(x){const m=JSON.parse(x);if(m.method==='logsSubscribe'){const c=m.params[0].mentions[0];seen.push(c);setTimeout(()=>this.onmessage?.({data:JSON.stringify({id:m.id,result:m.id})}),1);}}close(){}}
  for(let i=1;i<=30;i++)f.addToken({mint:id(i),creator:id(200),reserve:1e9});f.setSolUsd(100);
  const spare=[id(40),id(41)];for(const m of spare)for(let i=0;i<30;i++)f.ingest({sig:m+i,mint:m,wallet:id(100+i),side:'buy',sol:.5,tokens:1e6,price:5e-8,time:Date.now()});
  assert.ok(f.subs().includes(spare[0]),'by itself it would take a place of the first account');
  const link=startFeed(f,{WS,apart:()=>spare});await new Promise(r=>setTimeout(r,30));link.sync();await new Promise(r=>setTimeout(r,10));const w=link.watching();link.stop();
  assert.ok(spare.every(m=>w.has(m)));assert.equal([...w].filter(m=>!spare.includes(m)).length,24);
});
test('W14. its price questions do not silence the coin finder',async()=>{
  const j=jupiter({raw:'',api:async()=>({ok:true,status:200})});await j.fetch('https://api.jup.ag/swap/v1/quote',{},true);assert.equal(j.offerAt(),0);assert.equal(j.recent(),0,'the coin finder goes on');assert.equal(j.recent(true),1,'but the new account sees every question');await j.fetch('https://api.jup.ag/swap/v1/quote',{});assert.ok(j.offerAt()>0);
});
test('W15. its own price question does not count as "Jupiter is busy" halfway through its buy',async()=>{
  let calls=0;const m=make({[A]:9e-5});m.wide=createWide({state:m.state,market:m.f,calm:()=>calls===0,quotes:async q=>{calls++;return {buy:{price:q.price},sell:{price:q.price*.98}};}});
  for(let i=0;i<3;i++)await m.go(1.01,{wide:m.wide});assert.deepEqual(heldMints(m.wide.book),[A]);
});
