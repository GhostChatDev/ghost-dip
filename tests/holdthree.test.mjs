// The owner's rules for the paper bot: no limit on the rise, 1.5 buys for each sell, and up to 3 coins at once. Real money keeps its own rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as S from '../strategy.mjs';
import {heldOf,heldMints,seat,inPairs} from '../held.mjs';
import * as E from '../engine.mjs';
import {scanBoth,scanPaper,exitFromTrade,replayRun,tapFeed,shadowBook} from '../engine.mjs';
import {createFeed} from '../feed.mjs';
import {testBooks,otherCoins,exitTests,booksTable} from '../testbooks.mjs';
import {report,picks} from '../desk.mjs';
import {record,portfolioView,paperMoney} from '../portfolio.mjs';
import {learnView,closedTrades} from '../learn.mjs';
import {audit} from '../audit.mjs';
import {booksPaper} from '../books.mjs';
import {paperReport} from '../paper-report.mjs';
import {robust} from '../robust.mjs';
import {rulesLine} from '../plain.mjs';
import {b58encode} from '../pumplogs.mjs';

const adr=n=>b58encode(Buffer.alloc(32,n)),[A,B,C,D]=[1,2,3,4].map(adr),src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const row=(mint,price=1e-5,over={})=>({mint,name:'T',cap:price*1e9,price,native:price/100,at:Date.now(),priceAt:Date.now(),source:'feed',buys:30,sells:5,change:20,volume:4000,...over});
const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-6,(m??'')+' '+a+' is not '+b);
// A made-up market: prices by coin, changed by the test.
const market=px=>({px,sold:new Set(),quotes(){return Object.entries(this.px).map(([m,p])=>row(m,p));},quote(m){return this.px[m]?row(m,this.px[m]):null;},coins:()=>[],safetyOf(m){return {creatorSold:this.sold.has(m),known:true,buyers30:20,topShare:.1};},status:()=>({up:true,solUsd:100})});
const up=(f,k)=>{for(const m of Object.keys(f.px))f.px[m]*=k;};
const scan=(b,f,over={})=>scanPaper({b,feed:f,feedUp:true,rules:S.PAPER,...over});
const three=async(px={[A]:9e-6,[B]:9.1e-6,[C]:9.2e-6,[D]:9.3e-6},over={})=>{const f=market(px),b=S.book(100),said=[];said.push(await scan(b,f,over));for(let i=0;i<4;i++){up(f,1.01);said.push(await scan(b,f,over));}return {f,b,said};};

test('H1. the paper rules: any rise, 1.5 buys for each sell, 3 coins; everything else and the real-money rules are as before',()=>{
  const {maxRise,buyRatio,hold,...same}=S.PAPER,{maxRise:r,buyRatio:q,hold:h,...old}=S.RULES;assert.deepEqual(same,old);assert.deepEqual([maxRise,buyRatio,hold],[0,1.5,3]);assert.deepEqual([r,q,h],[60,2,1]);
  const p=x=>S.eligible(row(A,1e-5,x),S.PAPER),live=x=>S.eligible(row(A,1e-5,x));
  assert.ok(p({change:400}));assert.ok(!live({change:400}));assert.ok(!live({change:61}));assert.ok(live({change:60}));
  assert.ok(p({buys:30,sells:20}));assert.ok(!p({buys:30,sells:21}));assert.ok(!live({buys:30,sells:16}));assert.ok(live({buys:30,sells:15}));
  for(const x of [{change:0},{change:-5},{buys:14,sells:1},{volume:499},{cap:7999},{cap:15001}])assert.ok(!p(x),JSON.stringify(x));
});
test('H2. it buys up to three different coins, one a scan, and never a fourth',async()=>{
  const {b,said}=await three();assert.equal(heldOf(b).length,3,said.join(' | '));assert.equal(new Set(heldMints(b)).size,3);assert.equal(b.log.length,3);assert.equal(said.filter(x=>/^Buy/.test(x)).length,3);assert.equal(said.at(-1),'Holding');
  near(b.cash,100-heldOf(b).reduce((n,p)=>n+p.cost,0),'cash');
});
test('H3. each coin is sold by its own price; the others stay, the money adds up, and a free place is filled again with another coin',async()=>{
  const {b,f}=await three(),[x,y,z]=heldOf(b).map(p=>({...p}));f.px[y.mint]*=1.3;
  assert.equal(await scan(b,f),'Sell: profit');assert.deepEqual(heldMints(b).sort(),[x.mint,z.mint].sort());assert.equal(b.last,y.mint);
  f.px[x.mint]*=.8;assert.equal(await scan(b,f),'Sell: stop');assert.deepEqual(heldMints(b),[z.mint]);assert.equal(b.pos.mint,z.mint);assert.equal(b.pos.qty,z.qty);
  const nets=S.PAPER&&closedTrades(b.log);assert.equal(nets.length,2);assert.deepEqual(nets.map(t=>t.mint),[y.mint,x.mint]);assert.ok(nets[0].net>0&&nets[1].net<0);
  near(b.cash,100+nets.reduce((n,t)=>n+t.net,0)-z.cost,'cash');near(b.daily,nets.reduce((n,t)=>n+t.net,0),'today');
  const left=[A,B,C,D].find(m=>!b.log.some(l=>l.mint===m));for(let i=0;i<3;i++){for(const m of [left])f.px[m]*=1.01;await scan(b,f);}assert.ok(heldMints(b).includes(left),'the coin it never had');
});
test('H4. a trade of any held coin runs that coin\'s own exit at once, also when its creator sells',async()=>{
  const {b,f}=await three(),m=b.more[1].mint;f.px[m]*=1.25;assert.equal(await exitFromTrade(b,f,m,()=>true,S.PAPER,true),'profit');assert.ok(!heldMints(b).includes(m));
  const first=b.pos.mint;f.sold.add(first);assert.equal(await exitFromTrade(b,f,first,()=>true,S.PAPER,true),'creator sold');assert.equal(heldOf(b).length,1);assert.ok(b.pos);assert.equal(await exitFromTrade(b,f,first,()=>true,S.PAPER,true),null);
});
test('H5. two sales at the same moment do not lose or double anything',async()=>{
  const {b,f}=await three(),ms=heldMints(b);up(f,1.3);await Promise.all([...ms,...ms].map(m=>exitFromTrade(b,f,m,()=>true,S.PAPER,true)));
  assert.equal(heldOf(b).length,0);assert.equal(b.pos,null);assert.equal(b.log.filter(l=>l.side==='sell').length,3);near(b.cash,100+closedTrades(b.log).reduce((n,t)=>n+t.net,0));
});
test('H6. one coin without a price does not stop the sale or the purchase of the others',async t=>{
  const f=market({[A]:9e-6}),b=S.book(100);await scan(b,f);up(f,1.01);await scan(b,f);assert.equal(b.pos.mint,A);
  delete f.px[A];f.px[B]=9e-6;await scan(b,f);up(f,1.01);await scan(b,f);assert.deepEqual(heldMints(b),[A,B]);assert.equal(b.stuck.mint,A);
  f.px[B]*=1.3;await scan(b,f);assert.deepEqual(heldMints(b),[A]);assert.equal(b.stuck.mint,A);
  const real=Date.now;let shift=0;Date.now=()=>real()+shift;t.after(()=>{Date.now=real;});let said;for(let i=0;i<33;i++){shift+=60000;said=await scan(b,f);}
  assert.equal(heldOf(b).length,0,'written off after 30 minutes: '+said);assert.equal(b.stuck,null);
});
test('H7. the AI is asked while there is a free place, never about a coin it already holds, and not at all with three',async()=>{
  const asked=[],{b}=await three(undefined,{approve:async q=>{asked.push(q.mint);return true;}});assert.equal(asked.length,3);assert.deepEqual([...asked].sort(),heldMints(b).sort());
});
test('H8. the day limit of $2 counts for all places together',async()=>{
  const {b,f}=await three();b.daily=-2.5;f.px[heldMints(b)[0]]*=.8;await scan(b,f);assert.equal(heldOf(b).length,2);up(f,1.01);assert.match(await scan(b,f),/Limit reached|Holding/);assert.equal(heldOf(b).length,2);
});
test('H9. the comparison books follow: the rules-only book and the test books hold as many as the account, two',async()=>{
  const state={paper:S.book(100),ai:{log:[]}};state.rules=shadowBook(state.paper);const tests=testBooks(state,0),f=market({[A]:9e-6,[B]:9.1e-6,[C]:9.2e-6,[D]:9.3e-6}),go=()=>scanBoth({b:state.paper,shadow:state.rules,tests,feed:f,feedUp:true,rules:{...S.PAPER,hold:2}});
  await go();for(let i=0;i<4;i++){up(f,1.01);await go();}
  assert.equal(heldOf(state.rules).length,2);for(const t of tests){assert.equal(t.rules.hold,2);assert.deepEqual(heldMints(t.book).sort(),heldMints(state.paper).sort(),t.name);}
  const m=state.paper.more[0].mint;f.px[m]*=1.25;await go();assert.ok(!heldMints(state.paper).includes(m));assert.ok(tests.every(t=>heldMints(t.book).includes(m)),'+30 and more: not yet');
  f.px[m]*=1.1;assert.equal(await exitTests(tests,f,m,()=>true),true);assert.ok(!heldMints(tests[0].book).includes(m));assert.ok(heldMints(tests[2].book).includes(m));
  assert.ok(otherCoins(state).includes(m));for(const p of state.paper.more??[])assert.ok(otherCoins(state).includes(p.mint),'every coin it holds keeps a live price');assert.ok(!otherCoins(state).includes(state.paper.pos.mint));
  assert.equal(booksTable(state,0).rows[0].closed,1);
});
// buy A, buy B, sell B (+), buy C, sell A (-); C stays open
const mixed=()=>{const b=S.book(100);let t=Date.now()-600000;const line=(side,mint,price,qty,reason)=>b.log.push({time:t+=1000,mode:'paper',side,mint,qty,price,fee:.1,reason});
  line('buy',A,1,5,'rising momentum');line('buy',B,2,2,'rising momentum');line('sell',B,3,2,'profit');line('buy',C,1,4,'rising momentum');line('sell',A,.8,5,'stop');
  b.pos={mint:C,time:t-1000,qty:4,price:1,cost:4.1};b.cash=100-5.1-4.1+5.9-4.1+3.9;b.daily=1.8-1.2;return b;};
test('H10. overlapping trades are paired by coin wherever the journal is read: profit, wins, the gate to real money, the checks',()=>{
  const b=mixed(),state={paper:b,rules:null,ai:{log:[]}};near(S.liveGate(b).net,.6);assert.equal(S.liveGate(b).closes,2);assert.deepEqual([...S.lossBlocks(b).keys()],[A]);
  const r=report(b,[]);near(r.realized,.6);assert.deepEqual([r.wins,r.losses,r.closed],[1,1,2]);near(r.start,100);assert.equal(r.auditOk,true,r.audit);
  const l=learnView(state).journal;assert.deepEqual([l.closed,l.wins],[2,1]);near(l.net,.6);assert.deepEqual(l.opens.map(o=>o.mint),[C]);
  const p=portfolioView(state).stats;assert.deepEqual([p.trades,p.wins],[2,1]);near(p.net,.6);
  const k=booksPaper(b,100);assert.equal(k.ok,true,k.problems.join());const d=paperReport(b.log);assert.deepEqual(d.problems,[]);assert.equal(d.total.closes,2);near(d.total.net,.6);
  assert.equal(robust(b.log).closes,2);
});
test('H11. a journal that is wrong is still found out: a fourth coin, a sale of nothing, a coin missing from the book',()=>{
  const b=mixed();b.pos=null;assert.equal(audit(b.log,[]).ok,false);assert.equal(audit(b.log,[{mint:C,qty:4}]).ok,true);assert.equal(audit(b.log,[{mint:C,qty:5}]).ok,false);assert.equal(audit(b.log,[{mint:C,qty:4},{mint:D,qty:1}]).ok,false);
  const four=['1','2','3','4'].map((m,i)=>({time:1000+i,mode:'paper',side:'buy',mint:m,qty:1,price:1,fee:0,reason:'x'})),pos=four.map(f=>({mint:f.mint,qty:1}));assert.equal(audit(four.slice(0,3),pos.slice(0,3)).ok,true);assert.equal(audit(four,pos).ok,false);assert.ok(paperReport(four).problems.length);
  assert.equal(audit([...b.log,{...b.log[2],time:Date.now()}],[{mint:C,qty:4}]).ok,false);
});
test('H12. a journal of one coin at a time is read exactly as before, also a broken one',()=>{
  const b=mixed(),one=[b.log[0],b.log[4],b.log[1],b.log[2],b.log[3]];assert.equal(inPairs(one),one);assert.equal(inPairs([b.log[2]]).length,1);assert.deepEqual(inPairs(null),[]);
});
test('H13. the value of the account counts every coin it holds, each at its own price',()=>{
  const b=S.book(90);b.pos={mint:A,time:1,qty:5,price:1,cost:5};b.more=[{mint:B,time:2,qty:5,price:1,cost:5}];const state={paper:b,ai:{log:[]}};
  record(state,{now:1e6,running:true,price:2,prices:{[B]:3}});assert.equal(state.history.at(-1).total,90+10+15);
  b.pos=b.more.shift();record(state,{now:1.1e6,running:true,price:null});assert.equal(state.history.at(-1).total,90+15,'a restart or a missing price keeps the last one seen');
  const b2=S.book(45);b2.pos={mint:A,time:1,qty:5,price:1,cost:5};b2.more=[{mint:B,time:2,qty:5,price:1,cost:5}];b2.log=[A,B].map(m=>({side:'buy',mint:m,qty:4.9,price:1,fee:.1}));assert.equal(paperMoney({paper:b2},100),true);near(b2.cash,90);
});
test('H14. the Desk lists every coin it holds, and says that a place is free or that all three are taken',async()=>{
  const {b,f}=await three(),r=report(b,f.quotes(),{up:true});assert.equal(r.positions.length,3);assert.deepEqual(r.positions.map(p=>p.mint),heldMints(b));assert.ok(r.positions.every(p=>Number.isFinite(p.move)&&Number.isFinite(p.open)));near(r.open,r.positions.reduce((n,p)=>n+p.open,0));near(r.start,100);
  assert.equal(r.rules.hold,3);assert.match(picks(b,f.quotes(),{up:true}).why,/3 coins/);b.more.pop();assert.doesNotMatch(picks(b,f.quotes(),{up:true}).why,/no new buys/);
  assert.equal(report({...b,mode:'live'},[]).rules.hold,1);assert.match(rulesLine([row(A)],S.PAPER),/1\.5 buys for each sell.*going up/);assert.doesNotMatch(rulesLine([row(A)],S.PAPER),/60%/);
  assert.match(src('deskpage.mjs'),/s\.positions/);assert.match(src('serviceRules.mjs'),/WIDE\.hold/);
});
test('H15. the worker: paper uses the paper rules, asks for prices of every coin it holds, and real money never sees them',()=>{
  const r=src('runner.mjs');assert.match(r,/rules:rulesNow\(state\),feed:market/);assert.match(r,/import \{[^}]*rulesNow[^}]*\} from '\.\/wide\.mjs'/);assert.match(r,/heldMints\(b\)/);assert.ok(!/PAPER|held\.mjs/.test(src('botrun.mjs')+src('usdcbot.mjs')+src('wallet.mjs')));
  assert.match(r,/if\(live\)result=await step\(b,awake\(rows,resting,b\.pos\?\.mint\),approve,refresh,\(\)=>running,order,canBuy,entryOpts\(true,feed\?\.status\(\)\)\)/);
});
test('H16. a recording with three coins replays to the same trades, and an old recording keeps the old rules',async t=>{
  const T0=Date.parse('2026-12-20T10:00:00Z'),real=Date.now;let now=T0;Date.now=()=>now;t.after(()=>{Date.now=real;});
  const ev=[],feed=tapFeed(createFeed(),(type,data)=>ev.push(structuredClone({t:now,type,data}))),rec={record:(type,data,at=now)=>ev.push(structuredClone({t:at,type,data}))},b=S.book(100),left={};let k=0;feed.setSolUsd(100);
  for(const m of [A,B,C])feed.addToken({mint:m,curve:adr(40),creator:adr(50),reserve:left[m]=1e9,sig:'born'+m});
  const buy=async(m,p)=>{for(let j=0;j<3;j++)await one(m,p);};
  const one=async(m,p)=>{left[m]-=1e5;k++;feed.ingest({sig:'t'+k,mint:m,wallet:adr(60+k%20),side:'buy',sol:.4,tokens:1e5,price:p/100,time:now+=1,reserve:left[m]});await exitFromTrade(b,feed,m,()=>true,S.PAPER,true);};
  for(let i=0;i<8;i++){for(const m of [A,B,C])await buy(m,4e-6*(1+i*.15));now+=300;}
  const go=()=>scanPaper({rec,b,feed,feedUp:true,rules:S.PAPER,paperSafety:true});await go();
  for(let i=1;i<6;i++){now+=3000;for(const m of [A,B,C])await buy(m,8.3e-6*(1+i*.01));await go();}
  assert.equal(heldOf(b).length,3,JSON.stringify(b.log.map(l=>l.side)));now+=1000;await buy(B,1.15e-5);now+=1000;await buy(A,6e-6);now+=1000;await go();
  assert.equal(heldOf(b).length,1);const fills=x=>x.log.map(l=>[l.side,l.mint,l.time,l.price]);
  Date.now=real;assert.deepEqual(fills((await replayRun(ev,{cash:100})).sets.default.book),fills(b));
  const old=ev.map(e=>e.type==='tick'?{...e,data:{...e.data,rules:undefined}}:e);assert.equal((await replayRun(old,{cash:100})).sets.default.book.log.length,0,'up over 60% in 5 minutes: the old rules never bought it');
});
// Found by the review: timing.
test('H17. a slow or failed search for new coins never holds up the price of a coin it holds, and never replaces it',async()=>{
  let give,asked=0;const next=E.inBackground(()=>{asked++;return new Promise(r=>{give=r;});});
  assert.deepEqual(next(),[]);assert.deepEqual(next(),[]);await null;assert.equal(asked,1,'one search at a time');give([row(B)]);await new Promise(r=>setTimeout(r));assert.deepEqual(next().map(r=>r.mint),[B]);
  const bad=E.inBackground(async()=>{throw Error('no answer');});bad();await new Promise(r=>setTimeout(r));assert.deepEqual(bad(),[]);
  const out=E.addNew([row(A,5e-6)],[row(A,1e-5),row(B)]);assert.deepEqual(out.map(r=>[r.mint,r.price]),[[A,5e-6],[B,1e-5]]);assert.deepEqual(E.addNew([],[row(B,1e-5,{at:Date.now()-13000})]),[],'an old row is left out');
  assert.match(src('runner.mjs'),/else rows=market\.quotes\(\);/,'practice: no search in the scan at all, market.mjs looks on its own timer');
});
test('H18. while the AI is asked, held coins are still sold by the clock and by DEX Screener prices, in every paper book, and replay does the same',async t=>{
  const real=Date.now,T0=Date.parse('2026-12-20T10:00:00Z');let now=T0;Date.now=()=>now;t.after(()=>{Date.now=real;});
  const f={...market({}),status:()=>({up:true,solUsd:100})},b=S.book(90),ticks=[],mk=(mint,cost)=>({mint,time:T0-599000,qty:5e5,price:1e-5,cost}),dex=(m,p)=>row(m,p,{source:undefined,priceAt:undefined});
  b.pos=mk(A,5);b.more=[mk(B,5)];const shadow=S.book(95);shadow.pos=mk(B,5);const tests=[{book:S.book(95),rules:S.PAPER,lossUsd:10}];tests[0].book.pos=mk(A,5);
  const pass=rows=>E.sellPass({rec:{record:(type,data)=>ticks.push({t:now,type,data})},b,shadow,tests,feed:f,dex:rows,feedUp:true,running:()=>true,rules:S.PAPER,paperSafety:true});
  assert.equal(await pass([dex(A,1e-5),dex(B,1e-5)]),null);assert.equal(heldOf(b).length,2);
  now+=2000;assert.equal(await pass([dex(A,1e-5),dex(B,1e-5)]),'Sell: time');assert.equal(heldOf(b).length,0);assert.equal(shadow.pos,null);assert.equal(tests[0].book.pos,null);assert.equal(b.log.length,2);
  assert.equal(ticks.length,2);assert.ok(ticks.every(x=>x.data.sellOnly===true&&x.data.rows.length===2&&x.data.rules.hold===3));
  now+=1000;await pass([dex(C,9e-6)]);assert.equal(ticks.length,2,'nothing held: nothing to do or to save');
  assert.match(src('runner.mjs'),/sellPass\(\{b:state\.paper/);
});
test('H19. a recorded sale-only look never buys in replay, and it does sell',async()=>{
  const T0=Date.parse('2026-12-20T10:00:00Z'),real=Date.now;const at=(t,price,more={})=>({t,type:'tick',data:{rows:[row(A,price,{at:t,priceAt:t,source:undefined,smart:undefined})],feedUp:true,blocked:[],rules:{maxRise:0,buyRatio:1.5,hold:3},...more}});
  const go=async ev=>(await replayRun(ev,{cash:100})).sets.default.book.log.map(l=>[l.side,l.reason]);
  assert.deepEqual(await go([at(T0,1e-5),at(T0+3000,1.01e-5,{sellOnly:true}),at(T0+6000,1.02e-5,{sellOnly:true})]),[]);
  const buys=await go([at(T0,1e-5),at(T0+3000,1.01e-5)]);if(buys.length)assert.deepEqual(await go([at(T0,1e-5),at(T0+3000,1.01e-5),at(T0+6000,5e-6,{sellOnly:true})]),[...buys,['sell','stop']]);
  assert.equal(Date.now,real);
});
test('H20. a loss of another held coin during the very last check still stops the buy at the $2 day limit',async()=>{
  const f=market({[A]:9e-6,[B]:9.1e-6}),b=S.book(100);await scan(b,f);up(f,1.01);await scan(b,f);const first=b.pos.mint,other=first===A?B:A;b.daily=-1.8;let n=0;up(f,1.01);
  const said=await scan(b,f,{paperSafety:true,confirm:async()=>{if(++n===2){f.px[first]*=.8;await exitFromTrade(b,f,first,()=>true,S.PAPER,true);}return true;}});
  assert.equal(said,'Limit reached');assert.ok(b.daily<-2);assert.ok(!heldMints(b).includes(other));
});
test('H21. the status line never counts the paper coins while real money is on',()=>{
  assert.match(src('runner.mjs'),/held:live\|\|botOn\?0:heldOf\(state\.paper\)\.length/);
});
