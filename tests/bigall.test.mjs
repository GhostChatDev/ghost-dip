// The owner's own practice account trades the bigger coins too (2026-12-25), and sales are quicker and use what Jupiter really pays. Paper only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as S from '../strategy.mjs';
import {WIDE,createWide,moveUp,wideView} from '../wide.mjs';
import {createMarket,fairOffer} from '../market.mjs';
import {scanBoth,exitFromTrade,sellPass} from '../engine.mjs';
import {TEST_BOOKS,testBooks,booksTable} from '../testbooks.mjs';
import {picks,report,feedLine} from '../desk.mjs';
import {realGate,pageGate} from '../lock.mjs';
import {heldMints} from '../held.mjs';
import {b58encode} from '../pumplogs.mjs';
const id=n=>b58encode(Buffer.alloc(32,n)),[A,B]=[1,2].map(id),src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const row=(m,o={})=>({mint:m,cap:1e5,price:1e-4,native:1e-6,at:Date.now(),priceAt:Date.now(),source:'market',dex:'pumpswap',liq:4e4,buys:60,sells:20,change:6,volume:9000,...o});
const fake=px=>({quotes:()=>Object.keys(px).map(m=>row(m,{price:px[m],cap:px[m]*1e9})),quote:m=>px[m]?row(m,{price:px[m],cap:px[m]*1e9}):null,trades:()=>[],traders:()=>25,safetyOf:()=>({verdict:null}),status:()=>({up:true})});
const trade=(b,mint,cap,win,time)=>b.log.push({mode:'paper',side:'buy',mint,time,price:1,qty:5,fee:.1,at:{cap}},{mode:'paper',side:'sell',mint,time:time+1,price:win?1.5:.8,qty:5,fee:.1,reason:'x'});

test('A1. your account buys bigger coins by the new rules, and the test books copy it with their own exits',async()=>{
  const state={paper:S.book(100),ai:{log:[]}},px={[A]:9e-5,[B]:9e-6};moveUp(state,5);const tests=testBooks(state,0),m=fake(px),own=createWide({state,market:m,book:state.paper,quotes:async q=>({buy:{price:q.price*1.01},sell:{price:q.price*.99}})});
  const shadow=state.rules={...S.book(100)};
  for(let i=0;i<3;i++){for(const k in px)px[k]*=1.005;await scanBoth({b:state.paper,rules:WIDE,feed:m,feedUp:true,paperSafety:true,quotesFor:own.quotes,resting:own.no,tests,shadow});}
  assert.deepEqual(heldMints(state.paper),[A]);assert.deepEqual(heldMints(shadow),[A]);assert.ok(tests.every(t=>heldMints(t.book).includes(A)));
  assert.ok(TEST_BOOKS.every(t=>t.rules.capMin===60000&&t.rules.timeMs===WIDE.timeMs&&t.rules.exitCap===WIDE.exitCap));assert.equal(booksTable(state,0).rows[0].name,'+15/-8');
  px[A]=state.paper.pos.price*.915;await sellPass({b:state.paper,shadow,tests,feed:m,feedUp:true,rules:WIDE,paperSafety:true});assert.deepEqual([heldMints(state.paper),heldMints(shadow)],[[],[]]);assert.ok(tests.every(t=>heldMints(t.book).includes(A)),'they stop later');
});
test('A2. the move is made once: your money and trades stay, the accounts it replaces are put away with their trades',()=>{
  const state={paper:S.book(100),rules:{...S.book(90),since:1},tests:{since:1,aiFrom:0,books:{'+30/-10':S.book(80)}},wide:{v:2,since:2,book:{...S.book(98),log:[{mint:A}]}}};trade(state.paper,A,9000,false,1);state.paper.cash=98.55;
  moveUp(state,50);assert.equal(state.paper.cash,98.55);assert.equal(state.paper.log.length,2);assert.equal(state.big.since,50);assert.ok(!state.wide&&!state.rules&&!state.tests);
  assert.deepEqual(state.past.map(p=>p.key).sort(),['rules','tests','wide']);assert.equal(state.past.find(p=>p.key==='wide').book.log.length,1);const n=JSON.stringify(state);moveUp(state,60);assert.equal(JSON.stringify(state),n);
  const v=wideView(state);assert.equal(v.now.closed,0,'counts from the move');assert.equal(v.next,null);assert.match(v.say,/0 of 200/);trade(state.paper,A,9e4,true,70);assert.equal(wideView(state).now.closed,1);
});
test('A3. real money stays locked: it still trades by the small-coin rules, so trades with bigger coins do not open it',()=>{
  const b=S.book(100);for(let i=0;i<210;i++)trade(b,A,1e5,true,i*10);assert.equal(S.liveGate(b,0).ok,true,'why the lock is needed');
  const state={paper:b};assert.equal(realGate(state,0).ok,false);assert.equal(realGate(state,0).closes,0);const p=pageGate(state,0);assert.deepEqual([p.ok,p.closes,p.other],[false,210,true]);
  const c=S.book(100);for(let i=0;i<210;i++)trade(c,A,9000,true,i*10);assert.equal(realGate({paper:c},0).ok,true,'never stricter for the rules it was made for');for(let i=0;i<9;i++)trade(c,B,2e5,false,5000+i*10);assert.equal(realGate({paper:c},0).closes,210);
  const r=src('runner.mjs');assert.doesNotMatch(r,/[^l]liveGate\(/);assert.match(src('deskpage.mjs'),/g\.other/);
});
test('A4. a sale at a live offer is booked at that offer; the pool fee is in it and is not taken twice',async()=>{
  const sale=async q=>{const b=S.book(100);b.pos={mint:A,price:1e-4,qty:5e4,cost:5,time:Date.now()};await S.exitOnTrade(b,row(A,q),()=>true,WIDE,()=>'x');return b.log.at(-1);};
  const real=await sale({price:1e-4,sell:.985e-4});assert.equal(real.price,.985e-4);assert.ok(Math.abs(real.fee-(4.925*.01+.02))<1e-9);const old=await sale({price:1e-4});assert.ok(Math.abs(old.price-.99e-4)<1e-12);assert.ok(Math.abs(old.fee-(4.95*.0225+.02))<1e-9);
});
test('A5. a coin that costs over 3% to buy and sell again is not bought',()=>{const q={price:1},o=(b,s)=>({buy:{price:b},sell:{price:s}});assert.ok(fairOffer(q,o(1.01,.985)));assert.equal(fairOffer(q,o(1.01,.975)),null);});
test('A6. held coins are looked at every 2 to 9 seconds with one question, inside the same budget',async()=>{
  const real=Date.now;let now=real();Date.now=()=>now;try{for(const n of [1,3,6]){
    const mine=Array.from({length:n},(_,i)=>id(i+20)),cost=[],at=[];let bid=1e-4;
    const m=createMarket({held:()=>mine,ask:async()=>[],dex:async l=>l.map(x=>row(x,{pair:'p'})),offer:async()=>{cost.push([now,2]);return {buy:{price:1.01e-4},sell:{price:.99e-4}};},bid:async q=>{cost.push([now,1]);at.push([now,q.mint]);return bid;}});
    for(let i=0;i<60;i++){now+=1000;await m.round();}
    for(const [t] of cost)assert.ok(cost.filter(x=>x[0]>=t&&x[0]<t+10000).reduce((a,x)=>a+x[1],0)<=10);
    const mineAt=at.filter(x=>x[1]===mine[0]&&x[0]>now-40000).map(x=>x[0]),gap=Math.max(...mineAt.slice(1).map((t,i)=>t-mineAt[i]));assert.ok(gap<=(n===1?2000:n===3?6000:11000),n+' held: '+gap);
    bid=.9e-4;for(let i=0;i<9;i++){now+=1000;await m.round();}const q=m.quote(mine[0]);assert.equal(q.sell,.9e-4);assert.ok(Math.abs(q.price-.9e-4*(1/.99))<1e-8,'the middle, as when it was bought');
    bid=null;for(let i=0;i<9;i++){now+=1000;await m.round();}assert.ok(!m.quote(mine[0])||now-m.quote(mine[0]).at<12000);
  }}finally{Date.now=real;}
});
test('A7. jupBid asks one question: what a sale of a few dollars of the coin pays now',async()=>{
  const seen=[],p=await S.jupBid({mint:A,price:1e-4,usd:5,solUsd:100,api:async u=>{seen.push(new URL(u));return {ok:true,json:async()=>({outAmount:String(4.9/100*1e9)})};}});
  assert.equal(seen.length,1);assert.equal(seen[0].searchParams.get('inputMint'),A);assert.equal(seen[0].searchParams.get('amount'),String(5e4*1e6));assert.ok(Math.abs(p-.98e-4)<1e-10);assert.equal(await S.jupBid({mint:A,price:1e-4,usd:5,solUsd:null}),null);
});
test('A8. the desk says the sizes the bot really uses, and why a bigger coin is not bought',()=>{
  const b={...S.book(100),rules:WIDE},f={up:true,big:true,mints:31,lastMsgAt:Date.now(),why:()=>'its liquidity is not jumping'};
  const p=picks(b,[row(A)],f);assert.match(p.text,/1 in the \$60k–300k range/);assert.match(p.why,/liquidity is not jumping/);assert.match(picks(b,[],f).why,/\$60k–300k/);assert.match(picks({...S.book(100),mode:'live'},[],f).why,/\$8k–15k/);
  b.day=S.day();b.daily=-3;assert.doesNotMatch(picks(b,[row(A)],f).why,/daily limit/);b.daily=-10;assert.match(picks(b,[row(A)],f).why,/daily limit/);
  assert.match(feedLine(f),/^Feed live: 31 bigger coins/);assert.match(feedLine({...f,up:false}),/no new buys/);const r=report(b,[row(A)],f);assert.equal(r.rules.capMin,60000);assert.equal(r.scan[0].filter,true);
});
test('A9. the worker: the paper account, its copies and every sale use the bigger coins; the real-money parts keep theirs',()=>{
  const r=src('runner.mjs');assert.match(r,/createWide\(\{state,market,book:state\.paper/);assert.match(r,/moveUp\(state/);assert.match(r,/scanBoth\(\{b,rules:WIDE,feed:market/);assert.match(r,/sellPass\(\{b:state\.paper,shadow:state\.rules,[^\n]*feed:market/);
  assert.match(r,/onPrice:async mint=>\{if\(!running\|\|live\|\|botOn\)return;/);assert.match(r,/if\(live\)result=await step\(b,awake\(rows,resting,b\.pos\?\.mint\),approve,refresh,\(\)=>running,order,canBuy,entryOpts\(true/);
  const p=src('deskpage.mjs');assert.doesNotMatch(p,/\$8k–15k/);
});
test('A10. the AI steps, the journal and the open value use the rules of the account they speak about',async()=>{
  const {ask}=await import('../roles.mjs'),{learnView}=await import('../learn.mjs');
  const sent=async(id,paper)=>{let b;await ask({spent:0,pending:null,log:[],limit:5},id,row(A),'k',()=>{},async(u,o)=>{b=JSON.parse(o.body);return {ok:true,json:async()=>({usage:{cost:0},choices:[{finish_reason:'stop',message:{content:'X'}}]})};},paper);return b.messages;};
  let [job,data]=await sent('exit',{dayLoss:1,rules:WIDE});assert.doesNotMatch(job.content,/20%|10 minutes/);const l=JSON.parse(data.content);assert.deepEqual([l.takeProfitPct,l.stopLossPct,l.maxMinutes,l.dayLossLimitUsd],[15,8,120,10]);
  [job,data]=await sent('exit',null);assert.match(job.content,/\+20%.*10 minutes/);assert.doesNotMatch((await sent('risk',{dayLoss:1,rules:WIDE}))[0].content,/\$2/);
  const b=S.book(100);b.log.push({mode:'paper',side:'buy',mint:A,time:1,price:1,qty:5,fee:.1,at:{cap:1e5}},{mode:'paper',side:'sell',mint:A,time:2,price:1.2,qty:5,fee:.1,reason:'profit'},{mode:'paper',side:'buy',mint:B,time:3,price:1,qty:5,fee:.1,at:{cap:9000}},{mode:'paper',side:'sell',mint:B,time:4,price:1.2,qty:5,fee:.1,reason:'profit'});
  assert.deepEqual(learnView({paper:b}).journal.rows.map(r=>r.why),['reached the +20% target','reached the +15% target']);
  const h={...S.book(100),rules:WIDE};h.pos={mint:A,price:1e-4,qty:5e4,cost:5,time:Date.now()};assert.ok(Math.abs(report(h,[row(A,{sell:.985e-4})],{up:true}).open-(4.925*.99-.02-5))<1e-9);
});
test('A11. Smart wallets on: a bigger coin that a followed wallet bought is let through, any other one is not',async()=>{
  const {smartRule,smartApprove}=await import('../zone.mjs'),rule=smartRule([{name:'x',address:B}],[],m=>m===A?2:0),ok=smartApprove(async()=>true,true,true);
  assert.equal(rule.rest(A),null);assert.match(rule.rest(B),/no wallet you follow/);assert.equal(await ok(rule.mark(row(A))),true);assert.equal(await ok(rule.mark(row(B))),false);
  assert.match(src('runner.mjs'),/smartRule\(list,\[\],live\?null:follow\.count\)/);
});
