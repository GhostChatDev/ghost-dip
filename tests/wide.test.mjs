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
import {watchView} from '../watch.mjs';
import {heldMints,heldOf} from '../held.mjs';
import {b58encode} from '../pumplogs.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),id=n=>b58encode(Buffer.alloc(32,n)),[A,B,C]=[1,2,3].map(id);
const row=(mint,price)=>({mint,cap:price*1e9,price,native:price/100,at:Date.now(),priceAt:Date.now(),source:'feed',buys:30,sells:5,change:20,volume:4000});
const market=(px,people={})=>({px,people,quotes(){return Object.entries(px).map(([m,p])=>row(m,p));},quote:m=>px[m]?row(m,px[m]):null,coins:()=>[],births:()=>new Map(),
  trades:m=>Array.from({length:people[m]??25},(_,i)=>({time:Date.now(),side:i%4?'buy':'sell',wallet:m+i})),safetyOf:()=>({creatorSold:false,buyers30:20,topShare:.1}),status:()=>({up:true,solUsd:100})});
const make=(px,people,over={})=>{const f=market(px,people),state={paper:S.book(100),ai:{log:[]}};const wide=createWide({state,feed:()=>f});
  const go=(k=1.01,o={})=>{for(const m of Object.keys(px))px[m]*=k;return scanBoth({b:state.paper,rules:S.PAPER,feed:f,dex:[],feedUp:true,paperSafety:true,wide,...over,...o});};return {f,state,wide,go,b:state.wide.book};};

test('W1. the new rules are the owner\'s; everything else is as the first paper account; real money and the first account are untouched',()=>{
  const {capMin,capMax,takeProfitPct,stopLossPct,dayLossUsd,...rest}=WIDE,{capMin:a,capMax:b,takeProfitPct:c,stopLossPct:d,...paper}=S.PAPER;
  assert.deepEqual([capMin,capMax,takeProfitPct,stopLossPct,TRADERS],[4000,20000,30,15,20]);assert.deepEqual(rest,paper);assert.deepEqual([a,b,c,d],[8000,15000,20,8]);assert.equal(dayLossUsd,10);
  assert.ok(Object.isFrozen(WIDE));assert.ok(!('dayLossUsd' in S.RULES)&&!('dayLossUsd' in S.PAPER));
});
test('W2. it buys coins the first account does not, with its own money, and the first account stays as it was',async()=>{
  const m=make({[A]:5e-6,[B]:9e-6});await m.go();for(let i=0;i<4;i++)await m.go();
  assert.deepEqual(heldMints(m.b).sort(),[A,B].sort());assert.deepEqual(heldMints(m.state.paper),[B]);
  const alone=make({[A]:5e-6,[B]:9e-6});await alone.go(1.01,{wide:null});for(let i=0;i<4;i++)await alone.go(1.01,{wide:null});assert.equal(alone.state.paper.cash,m.state.paper.cash);
  assert.ok(Math.abs(m.b.cash-100+heldOf(m.b).reduce((n,p)=>n+p.cost,0))<1e-9);
});
test('W3. fewer than 20 different traders: no buy, and the next coin is tried',async()=>{
  const m=make({[A]:5e-6,[B]:6e-6},{[A]:19,[B]:20});await m.go();for(let i=0;i<4;i++)await m.go();assert.deepEqual(heldMints(m.b),[B]);
  const j=make({[A]:5e-6},{[A]:3});j.wide=null;const w=createWide({state:j.state,feed:()=>j.f,traders:()=>40});assert.equal(w.no(A),null,'Jupiter counts trades the live link missed');
});
test('W4. it sells at +30% or -15%, not at +20% or -8%, also between two scans',async()=>{
  const m=make({[A]:5e-6});await m.go();await m.go();const p=m.b.pos.price,at=async k=>{m.f.px[A]=p*k;return exitFromTrade(m.b,m.f,A,()=>true,WIDE,true);};
  assert.equal(await at(1.25),null);assert.equal(await at(.9),null);assert.equal(await at(1.301),'profit');
  const n=make({[A]:5e-6});await n.go();await n.go();n.f.px[A]=n.b.pos.price*.84;await sellPass({b:n.state.paper,tests:[n.wide],feed:n.f,feedUp:true,rules:S.PAPER});assert.equal(n.b.pos,null);assert.equal(n.b.log.at(-1).reason,'stop');
});
test('W5. a coin whose price offer failed rests a moment, so it cannot take the questions of the first account',async()=>{
  const asked=[],m=make({[A]:5e-6,[B]:5.1e-6},{},{quotesFor:async q=>{asked.push(q.mint);return q.mint===A?null:{buy:{price:q.price},sell:{price:q.price*.98}};}});
  await m.go();for(let i=0;i<4;i++)await m.go();assert.equal(asked.filter(x=>x===A).length,1);assert.deepEqual(heldMints(m.b),[B]);
});
test('W6. its own daily loss limit; the first account keeps its $2',async()=>{
  const m=make({[A]:9e-6});m.b.daily=-9;m.state.paper.daily=-2.5;await m.go();await m.go();assert.equal(heldOf(m.b).length,1);assert.equal(heldOf(m.state.paper).length,0);
  const n=make({[A]:9e-6});n.b.daily=-10;await n.go();await n.go();assert.equal(heldOf(n.b).length,0);assert.equal(heldOf(n.state.paper).length,1);
});
test('W7. a fault in the new account never stops the first one',async()=>{
  const m=make({[B]:9e-6});m.wide.no=()=>{throw Error('x');};await m.go();await m.go();assert.equal(heldOf(m.state.paper).length,1);
});
test('W8. it is kept over a restart, its coins keep a live price, and money added to the account comes here too',()=>{
  const m=make({[A]:5e-6}),before=m.b;createWide({state:m.state,feed:()=>m.f});assert.equal(m.state.wide.book,before);
  before.pos={mint:C,cost:5,price:1,qty:5,time:1};assert.ok(otherCoins(m.state).includes(C));
  const s={paper:S.book(55),ai:{log:[]}};createWide({state:s,feed:()=>null});paperMoney(s,100);assert.equal(s.wide.book.cash,100);
});
test('W9. the coin finder watches the wider sizes only on places that are free, and counts the coins as before',async()=>{
  const T=Date.now(),f=createFeed();let t=T;const caps={};for(let i=1;i<=30;i++){f.addToken({mint:id(i),creator:id(99),reserve:1e9,bought:0});caps[id(i)]=i<=14?9000:5500;}
  // 5,500 is already near the old range, 4,500 and 18,000 are new.
  for(let i=15;i<=30;i++)caps[id(i)]=i%2?4500:18000;
  const r=over=>createRadar({feed:f,now:()=>t,count:{},api:async()=>({ok:true,status:200,json:async()=>Object.entries(caps).map(([m,cap])=>({id:m,dev:id(99),mcap:cap,circSupply:1e9,updatedAt:new Date(t).toISOString(),stats5m:{numBuys:40,numSells:5,numTraders:33},audit:{devBalancePercentage:0}}))}),...over});
  const a=r({}),b=r({also:WIDE});await a.round();await b.round();const first=a.hot();assert.equal(first.length,14);assert.deepEqual(b.hot().slice(0,14).sort(),[...first].sort());assert.equal(b.hot().length,16);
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
  const r=src('runner.mjs');assert.match(r,/wide:live\|\|botOn\?null:wideView\(state\)/);assert.match(r,/liveGate\(state\.paper/);assert.doesNotMatch(src('wide.mjs'),/wallet\.mjs|usdcbot|botkey/);
  assert.ok(!JSON.stringify(watchView({mode:'paper',running:true,wide:{secret:1}})).includes('secret'));
  assert.ok(!/state\.wide|wide\.mjs/.test(src('usdcbot.mjs')+src('strategy.mjs')));
});
