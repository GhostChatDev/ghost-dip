// The owner's rules of 2026-12-26 for the small-coin practice account: two profit targets (TP1 and TP2), coins up to $1M, 1 SOL a buy and bigger
// buys once it has made money, and the two bets on a fall switched off. Practice money only; real money keeps its own rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as S from '../strategy.mjs';
import * as B from '../bigrules.mjs';
import * as W from '../wide.mjs';
import {booksPaper} from '../books.mjs';
import {audit} from '../audit.mjs';
import {closedTrades,learnView} from '../learn.mjs';
import {report} from '../desk.mjs';
import {heldOf,seat} from '../held.mjs';
import {scanPaper} from '../engine.mjs';
import {TEST_BOOKS} from '../testbooks.mjs';
import {createFalls,fallsView,FALL2} from '../falls.mjs';
import {watchView} from '../watch.mjs';
import {createTeam} from '../team.mjs';
import {createBrain} from '../brain.mjs';
import {picks} from '../desk.mjs';
import {plainStatus} from '../plain.mjs';
const {WIDE}=B,src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,(m??'')+' '+a+' is not '+b);
const A='A'.repeat(44),E=1e-4; // the price paid
const row=(price,o={})=>({mint:A,name:'T',cap:price*1e9,price,native:price/100,at:Date.now(),priceAt:Date.now(),source:'market',buys:30,sells:5,change:20,volume:4000,...o});
// A book with $610 that paid 1 SOL ($61) for the coin, by the code that makes every paper fill. cap = the coin's size when it was bought:
// $100k is a bigger coin (two steps), $40k a small one (all at once).
const bought=(rules=WIDE,cap=1e5)=>{const b=S.book(610);assert.equal(S.copyBuy(b,{mint:A,price:E,cost:61},1e9,rules),true);if(cap)b.pos.cap=cap;return b;}; // null = no size kept
const at=(b,k,rules=WIDE,o={})=>S.exitOnTrade(seat(b,A),row(E*k,o),()=>true,rules);
const flow=b=>b.log.reduce((n,f)=>n+(f.side==='buy'?-(f.qty*f.price+f.fee):f.qty*f.price-f.fee),610);

test('T1. TP1: at +8% half is sold, the money is banked at once, and the rest stays open',async()=>{
  const b=bought(),q=b.pos.qty;
  assert.equal(await at(b,1.081),'TP1');
  near(b.pos.qty,q/2);near(b.pos.half.qty,q/2);assert.equal(b.log.length,1,'the log gets one sale, at the end');
  const gross=E*1.081*.99*q/2;near(b.cash,549+gross-(gross*.0225+.02),'the half is paid in');near(b.daily,gross-(gross*.0225+.02)-30.5,'and counts for today');
  assert.equal(await at(b,1.1),null,'the rest waits for TP2');assert.equal(heldOf(b).length,1);
});
test('T2. TP2: the rest at +16%. The log holds one sale of the whole trade, so every reader of it stays right',async()=>{
  const b=bought(),q=b.log[0].qty;await at(b,1.081);
  assert.equal(await at(b,1.161),'profit');assert.equal(heldOf(b).length,0);
  assert.equal(b.log.length,2);const s=b.log[1];assert.equal(s.side,'sell');assert.equal(s.qty,q,'the whole position, to the last digit');assert.equal(s.reason,'TP1 (+8%), then TP2 (+16%)');
  near(b.cash,flow(b),'the money matches the log');near(b.daily,b.cash-610);
  const t=closedTrades(b.log);assert.equal(t.length,1);near(t[0].net,Number((b.cash-610).toFixed(6)));assert.ok(t[0].net>0);
  assert.ok(booksPaper(b,610).ok,booksPaper(b,610).problems.join());assert.ok(audit(b.log,null).ok);
  assert.equal(S.liveGate(b).closes,1,'one trade, not two, for the lock on real money');
});
test('T3. after TP1 the stop of the rest is the price paid',async()=>{
  const b=bought();await at(b,1.09);assert.equal(await at(b,1.001),null);
  assert.equal(await at(b,.999),'even');assert.equal(b.log[1].reason,'TP1 (+8%), then back at the buy price');assert.ok(Math.abs(closedTrades(b.log)[0].net)<1.5,'about even: what TP1 took pays for the rest, less the costs');
});
test('T4. after TP1 the 5 minutes, or a warning, sell what is left',async()=>{
  let b=bought();await at(b,1.09);b.pos.time-=301000;assert.equal(await at(b,1.05),'time');assert.equal(b.log[1].reason,'TP1 (+8%), then 5 minutes were over');
  b=bought();await at(b,1.09);assert.equal(await S.exitOnTrade(seat(b,A),row(E*1.05),()=>true,WIDE,()=>'posts on X warn about it'),'posts on X warn about it');assert.equal(b.log[1].reason,'TP1 (+8%), then posts on X warn about it');
  near(b.cash,flow(b));
});
test('T5. a jump straight past TP2 sells all at once; before TP1 the stop and the time are as they were',async()=>{
  let b=bought();assert.equal(await at(b,1.2),'profit');assert.equal(heldOf(b).length,0);assert.equal(b.log[1].reason,'TP2: +16% or more at once');near(b.cash,flow(b));
  b=bought();assert.equal(await at(b,.919),'stop');assert.equal(b.log[1].reason,'stop');near(b.cash,flow(b));
  b=bought();b.pos.time-=301000;assert.equal(await at(b,1.05),'time');assert.equal(b.log[1].reason,'time');
});
test('T6. while half is in: the books add up, and the open trade shows its whole result so far',async()=>{
  const b=bought();await at(b,1.09);
  assert.ok(booksPaper(b,610).ok,booksPaper(b,610).problems.join());assert.ok(audit(b.log,heldOf(b)).ok,audit(b.log,heldOf(b)).problems.map(p=>p.why).join());
  const r=report({...b,rules:WIDE},[row(E*1.05)]),p=heldOf(b)[0],now=E*1.05*.99*.9775*p.qty-.02;
  near(r.positions[0].open,now+(b.cash-549)-61,'the half already taken counts');near(r.start,610);assert.equal(r.auditOk,true);
  const pay=b.log[0];near(b.cash+now-610,r.positions[0].open);assert.equal(pay.side,'buy');
});
test('T7. the scan sells the same way, and the books still add up',async()=>{
  const b=bought();const feed={quotes:()=>[row(E*1.09)],quote:()=>row(E*1.09),coins:()=>[],safetyOf:()=>({}),status:()=>({up:true,solUsd:61})};
  assert.equal(await scanPaper({b,feed,feedUp:true,rules:WIDE}),'Sell: TP1');assert.ok(b.pos.half);
});
test('T8. real money and the test books sell as before: all at once, no TP1',async()=>{
  const held={pos:{mint:A,price:1,qty:5,cost:5,time:Date.now()}};
  for(const live of [true,false])assert.equal(S.exitReason(held,{cap:9000,price:1.09,native:1.09},live,S.RULES),null);
  assert.equal(S.paperReason(held,{cap:9000,price:1.09},S.RULES),null);assert.equal(S.paperReason(held,{cap:9000,price:1.2},S.RULES),'profit');
  assert.ok(!('tp2Pct' in S.RULES)&&!('tp2Pct' in S.PAPER));
  for(const t of TEST_BOOKS)assert.ok(!t.rules.tp2Pct,t.name);
  const b=bought(S.PAPER);assert.equal(await at(b,1.21,S.PAPER,{cap:9000}),'profit');assert.equal(b.log.length,2);assert.equal(b.log[1].reason,'profit');assert.equal(heldOf(b).length,0);
});

test('T9. a small coin, $60k or less when bought, is sold all at once at +8% (the owner\'s choice); so is one bought before the sizes were kept',async()=>{
  for(const [cap,k] of [[4e4,1.081],[6e4,1.2],[null,1.081]]){
    const b=bought(WIDE,cap);assert.equal(await at(b,k),'profit',String(cap));assert.equal(heldOf(b).length,0);assert.equal(b.log.length,2);assert.equal(b.log[1].reason,'profit');near(b.cash,flow(b));}
  const b=bought(WIDE,4e4);assert.equal(await at(b,1.07),null);assert.equal(await at(b,.919),'stop');
  const {b:s}=await buys(WIDE,4e-5);near(s.pos.cap,s.log[0].at.cap,'the size is kept with the position');assert.ok(s.pos.cap<=6e4);
  const big=(await buys(WIDE,3e-4)).b;assert.ok(S.twoSteps(big.pos,WIDE)&&!S.twoSteps(s.pos,WIDE));
});

test('S1. coins up to $1M, 1 SOL a buy; once proven $60k gets 2 SOL and $250k 3 SOL; real money is as before',()=>{
  assert.deepEqual([WIDE.capMax,WIDE.stake,WIDE.takeProfitPct,WIDE.tp2Pct,WIDE.stopLossPct,B.GROW.after,B.SIZE_SAY],[1e6,61,8,16,8,50,'$8k to $1M']);
  const size=(r,cap)=>S.sizeUsd(r,cap);
  assert.deepEqual([9000,6e4,60001,2.5e5,250001,1e6].map(c=>size(WIDE,c)),[61,61,61,61,61,61]);
  assert.deepEqual([9000,6e4,60001,2.5e5,250001,1e6].map(c=>size(B.GROWN,c)),[61,61,122,122,183,183]);
  assert.equal(size(S.RULES,3e5),5);assert.equal(S.stakeUsd({cash:100},B.GROWN,3e5),100);assert.equal(S.stakeUsd({cash:540},WIDE),61);
  assert.ok(S.eligible(row(9.9e-4),WIDE));assert.ok(!S.eligible(row(1.1e-3),WIDE));
});
const market=px=>({px,quotes(){return [row(this.px)];},quote(){return row(this.px);},coins:()=>[],safetyOf:()=>({}),status:()=>({up:true,solUsd:61})});
async function buys(rules,price,cash=610){
  const f=market(price),b=S.book(cash),asked=[];
  for(let i=0;i<4&&!b.pos;i++){await scanPaper({b,feed:f,feedUp:true,rules,quotes:async(q,usd)=>{asked.push(usd);return {at:Date.now(),buy:{price:q.price},sell:{price:q.price*.99}};}});f.px*=1.01;}
  return {b,asked};
}
test('S2. a buy takes the size of its coin, and its price offer is asked for that size',async()=>{
  for(const [rules,price,usd] of [[WIDE,3e-4,61],[B.GROWN,3e-4,183],[B.GROWN,9e-5,122],[B.GROWN,4e-5,61]]){
    const {b,asked}=await buys(rules,price);assert.ok(b.pos,'bought at '+price);near(b.pos.cost,usd,String(price));assert.deepEqual(asked,[usd]);}
});
test('S3. 1 SOL is the smallest buy: with less practice money than that it does not buy',async()=>{
  assert.equal((await buys(WIDE,3e-4,60)).b.pos,null);assert.ok((await buys(WIDE,3e-4,62)).b.pos);
});
const trades=(n,net,from)=>Array.from({length:n},(_,i)=>[{mode:'paper',side:'buy',mint:A,time:from+i*10,price:1,qty:61,fee:0},{mode:'paper',side:'sell',mint:A,time:from+i*10+1,price:1+net/61,qty:61,fee:0,reason:'profit'}]).flat();
test('P1. bigger buys begin after 50 finished trades with these rules that made money, and stop when they no longer did',()=>{
  const state={paper:S.book(100),big:{v:4,since:1000,first:5}};
  state.paper.log=trades(60,1,10);assert.equal(W.proven(state).n,0,'trades from before the rules do not count');assert.equal(W.rulesNow(state),WIDE);
  state.paper.log=trades(49,1,2000);assert.equal(W.rulesNow(state),WIDE);
  state.paper.log=trades(50,1,2000);assert.equal(W.rulesNow(state),B.GROWN);near(W.proven(state).net,50);
  state.paper.log=[...trades(50,1,2000),...trades(2,-30,9000)];assert.equal(W.rulesNow(state),WIDE,'no longer ahead');
  assert.equal(W.rulesNow({paper:S.book(100)}),WIDE);
});
test('P2. the count starts again for these rules, once; the money, the trades and the old labels stay',()=>{
  const state={paper:S.book(100),ai:{total:3,spent:0,log:[]},big:{v:3,since:1000,first:20,aiFrom:1},tests:{since:1000,aiFrom:0,books:{}}};state.paper.log=trades(2,1,1500);
  W.moveUp(state,5000);assert.deepEqual([state.big.v,state.big.since,state.big.first,state.big.jumpFrom,state.big.aiFrom],[4,5000,20,1000,3]);
  assert.equal(state.paper.log.length,4);assert.equal(state.paper.cash,100);assert.ok(state.tests,'the test books go on');
  assert.equal(W.wideView(state).now.closed,0);assert.deepEqual(learnView(state).journal.rows.map(r=>r.why),['reached the +8% target','reached the +8% target']);
  W.moveUp(state,9000);assert.equal(state.big.since,5000);
});
test('P3. the card says the two targets, the range and how far the bigger buys are',()=>{
  const state={paper:S.book(100)};W.moveUp(state,1);let v=W.wideView(state);
  assert.match(v.rules.now,/\$8k to \$1M/);assert.match(v.rules.now,/up to \$60k sell all at \+8%/);assert.match(v.rules.now,/TP1 half at \+8%/);assert.match(v.rules.now,/TP2 the rest at \+16%/);
  assert.match(v.rules.sizes,/Each buy is 1 SOL/);assert.match(v.rules.sizes,/0 of 50/);
  state.paper.log=trades(50,1,10);v=W.wideView(state);assert.match(v.rules.sizes,/2 SOL above \$60k and 3 SOL above \$250k/);
});

// The two bets on a fall are off: no new bet and no question asked; a bet that is already open is still followed to its end.
const HOUR=3600000,T=Date.UTC(2026,11,26),END=(T-HOUR)/1000;
const candleRows=()=>Array.from({length:200},(_,i)=>{const k=199-i,c=100*(1+.003*Math.sin(i*2.3))*(k<4?1.4**((4-k)/4):1);return [END-k*3600,c,c,c,c,1000];});
function falls(state,off,now=T+5*60000){
  const w={state,now,asked:0,price:100};
  w.f=createFalls({state,off,candles:async()=>{w.asked++;return candleRows();},perps:async()=>new Map([['WIF',{price:w.price,funding:0}]]),pools:async()=>new Map(),past:async()=>[],now:()=>w.now,on:()=>true,wait:async()=>{},pick:()=>0});
  w.run=async n=>{for(let i=0;i<n;i++){w.now+=60000;await w.f.tick();}};return w;
}
test('F1. switched off: nothing is asked, nothing is bet, and there is no card',async()=>{
  const w=falls({},true);await w.run(10);assert.equal(w.asked,0);assert.equal(w.state.falls,undefined);assert.equal(fallsView(w.state,true),null);
  const x=falls({falls:{since:1,open:[],side:[],done:[],seen:{},wait:[],skipped:0,pcts:[],n:0,wins:0,net:0,other:{n:0,sum:0}}},true);
  assert.equal(fallsView(x.state,true),null,'at once, before any look');await x.run(10);assert.equal(x.asked,0);assert.equal(x.state.falls.open.length,0);
});
test('F2. a bet that was open is followed to its end, then nothing new; its result stays on the card',async()=>{
  const state={},on=falls(state,false);await on.run(5);assert.equal(state.falls.open.length,1,'a bet while on');
  const off=falls(state,true,on.now);off.asked=0;off.price=90;await off.run(10);
  assert.equal(off.asked,0);assert.equal(state.falls.open.length,0);assert.equal(state.falls.done.length,1);
  const v=fallsView(state,true);assert.equal(v.off,true);assert.equal(v.done.length,1);
  falls(state,false,off.now);assert.equal(fallsView(state,true).off,undefined,'switched on again');
});
test('F3. the bot has both switched off, and the page and a visitor see it',()=>{
  const r=src('runner.mjs');assert.match(r,/createFalls\(\{state,\.\.\.liveSources\([^\n]*off:true,on:/);assert.match(r,/createFalls\(\{state,rule:FALL2,key:'falls2'[^\n]*off:true,on:/);
  assert.match(src('deskpage.mjs'),/Switched off/);
  const s={mode:'paper',curve:[],positions:[],learn:{journal:{rows:[]}}};
  assert.equal(watchView({...s,falls:{off:true,n:1,open:[],done:[]}}).falls.off,true);
});

test('V1. a visitor sees that half of an open trade is taken, and nothing more about it',()=>{
  const s={mode:'paper',curve:[],positions:[{mint:A,time:1,cost:28,price:E,move:5,open:3,half:{qty:1,gross:2,secret:'ZZ1'}},{mint:'B'.repeat(44),time:2,cost:61,price:E,move:0,open:0}],learn:{journal:{rows:[]}}};
  const v=watchView(s);assert.equal(v.coins[0].half,true);assert.ok(!('half' in v.coins[1]));assert.doesNotMatch(JSON.stringify(v),/ZZ1/);
});
test('V2. the runner: bigger buys by the rule, the price offers at the size of the coin, and a half sale is saved',()=>{
  const r=src('runner.mjs');assert.match(r,/scanBoth\(\{b,rules:rulesNow\(state\)/);assert.match(r,/if\(said\|\|fills\(\)!==n\)save\(\);/);
  assert.match(r,/sizeUsd\(rulesNow\(state\),q\.cap\)/);assert.match(src('deskpage.mjs'),/\$\('watchcoins'\)[\s\S]{0,400}p\.half\?' · TP1 taken, half is still in':''/);
});

// Four faults a second reader found.
test('R1. after TP1 the watcher is told the new stop and target of the rest, not those of the buy',async()=>{
  let now=Date.now(),pos=[{mint:A,time:now,price:1,tp:8,sl:8}];const st={},asked=[];
  const team=createTeam({st,ai:{spent:0,total:0,log:[],limit:10,day:S.day()},key:()=>'k',now:()=>now,held:()=>pos,sold:()=>null,facts:()=>({price:1.09,name:'x',start:{},now:{}}),
    api:async(u,o)=>{asked.push(JSON.parse(o.body).messages.map(m=>m.content).join(' '));return {ok:true,json:async()=>({usage:{cost:.001},choices:[{finish_reason:'stop',message:{content:'{"act":"HOLD","why":"x","lesson":"l","verdict":"LIKE","score":50}'}}]})};}});
  team.turn();assert.deepEqual([st.rows[0].tp,st.rows[0].sl],[8,8]);
  pos=[{...pos[0],tp:16,sl:0}];const tickle=async()=>{for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));};
  for(let i=0;i<30;i++){now+=1000;team.turn();await tickle();}
  assert.deepEqual([st.rows[0].tp,st.rows[0].sl],[16,0]);const watch=asked.filter(x=>x.includes('"targetPct"'));
  assert.ok(watch.length,'the watcher was asked');for(const x of watch){assert.match(x,/"targetPct":16/);assert.match(x,/"stopPct":0/);}
});
test('R2. with less than 1 SOL of practice money no AI is asked about a coin, and the desk says why',()=>{
  const q={...row(9e-5),priceAt:Date.now()},market={quotes:()=>[q],quote:()=>q,status:()=>({up:true}),safetyOf:()=>({verdict:null}),traders:()=>25};
  const next=cash=>createBrain({state:{paper:S.book(cash)},market}).next();
  assert.equal(next(100),A,'with the money it asks');assert.equal(next(40),null);
  assert.match(picks({...S.book(40),rules:WIDE},[q],{up:true,big:true,mints:1}).why,/cash is below \$61/);
});
test('R3. a test book is compared with the account over the same time only',()=>{
  const T=1e6,pair=(t,pct)=>[{mode:'paper',side:'buy',mint:A,time:t,price:1,qty:10,fee:0,at:{cap:9e4}},{mode:'paper',side:'sell',mint:A,time:t+1,price:1+pct/100,qty:10,fee:0,reason:'time'}];
  const since=Array.from({length:60},(_,i)=>pair(T+1000+i*10,i%2?2:-2)).flat(),before=Array.from({length:30},(_,i)=>pair(1000+i*10,6)).flat();
  const state={paper:{...S.book(100),log:since},tests:{since:500,aiFrom:0,books:{'+30/-10':{...S.book(100),log:[...before,...since]}}},big:{v:4,since:T,jumpFrom:T,first:500}};
  assert.ok(!learnView(state).learned.tips.some(t=>/\+30%/.test(t.text)),'the same trades since the change: no better');
});
test('R4. the status box says in words that the rest was sold at the buy price',()=>{
  assert.match(plainStatus({running:true,message:'Sell on trade: even'}),/just sold the rest at the buy price/);
});
