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
  const state={paper:S.book(100),ai:{log:[]}},px={[A]:9e-5,[B]:7e-6};moveUp(state,5);const tests=testBooks(state,0),m=fake(px),own=createWide({state,market:m,book:state.paper,quotes:async q=>({buy:{price:q.price*1.01},sell:{price:q.price*.99}})});
  const shadow=state.rules={...S.book(100)};
  for(let i=0;i<3;i++){for(const k in px)px[k]*=1.005;await scanBoth({b:state.paper,rules:WIDE,feed:m,feedUp:true,paperSafety:true,quotesFor:own.quotes,resting:own.no,tests,shadow});}
  assert.deepEqual(heldMints(state.paper),[A]);assert.deepEqual(heldMints(shadow),[A]);assert.ok(tests.every(t=>heldMints(t.book).includes(A)));
  assert.ok(TEST_BOOKS.every(t=>t.rules.capMin===5000&&t.rules.timeMs===7200000&&t.rules.exitCap===WIDE.exitCap));assert.equal(booksTable(state,0).rows[0].name,'+8/-8');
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
  const b={...S.book(100),rules:WIDE},f={up:true,big:true,mints:31,lastMsgAt:Date.now(),why:()=>'not enough more buyers than sellers'};
  const p=picks(b,[row(A)],f);assert.match(p.text,/1 in the \$5k–1M range/);assert.match(p.why,/more buyers than sellers/);assert.match(picks(b,[],f).why,/\$5k–1M/);assert.match(picks({...S.book(100),mode:'live'},[],f).why,/\$8k–15k/);
  b.day=S.day();b.daily=-3;assert.doesNotMatch(picks(b,[row(A)],f).why,/daily limit/);b.daily=-61;assert.match(picks(b,[row(A)],f).why,/daily limit/);
  assert.match(feedLine(f),/^Feed live: 31 coins/);assert.match(feedLine({...f,up:false}),/no new buys/);const r=report(b,[row(A)],f);assert.equal(r.rules.capMin,5000);assert.equal(r.scan[0].filter,true);
});
test('A9. the worker: the paper account, its copies and every sale use the bigger coins; the real-money parts keep theirs',()=>{
  const r=src('runner.mjs');assert.match(r,/createWide\(\{state,market,book:state\.paper/);assert.match(r,/moveUp\(state/);assert.match(r,/scanBoth\(\{b,rules:rulesNow\(state\),feed:market/);assert.match(r,/sellPass\(\{b:state\.paper,shadow:state\.rules,[^\n]*feed:market/);
  assert.match(r,/onPrice:async mint=>\{if\(!running\|\|live\|\|botOn\)return;/);assert.match(r,/if\(live\)result=await step\(b,awake\(rows,resting,b\.pos\?\.mint\),approve,refresh,\(\)=>running,order,canBuy,entryOpts\(true/);
  const p=src('deskpage.mjs');assert.doesNotMatch(p,/\$8k–15k/);
});
test('A10. the AI steps, the journal and the open value use the rules of the account they speak about',async()=>{
  const {ask}=await import('../roles.mjs'),{learnView}=await import('../learn.mjs');
  const sent=async(id,paper)=>{let b;await ask({spent:0,pending:null,log:[],limit:5},id,row(A),'k',()=>{},async(u,o)=>{b=JSON.parse(o.body);return {ok:true,json:async()=>({usage:{cost:0},choices:[{finish_reason:'stop',message:{content:'X'}}]})};},paper);return b.messages;};
  let [job,data]=await sent('exit',{dayLoss:1,rules:WIDE});assert.doesNotMatch(job.content,/20%|10 minutes/);const l=JSON.parse(data.content);assert.deepEqual([l.takeProfitPct,l.stopLossPct,l.maxMinutes,l.dayLossLimitUsd],[8,8,5,61]);
  [job,data]=await sent('exit',null);assert.match(job.content,/\+20%.*10 minutes/);assert.doesNotMatch((await sent('risk',{dayLoss:1,rules:WIDE}))[0].content,/\$2/);
  const b=S.book(100);b.log.push({mode:'paper',side:'buy',mint:A,time:1,price:1,qty:5,fee:.1,at:{cap:1e5}},{mode:'paper',side:'sell',mint:A,time:2,price:1.2,qty:5,fee:.1,reason:'profit'},{mode:'paper',side:'buy',mint:B,time:3,price:1,qty:5,fee:.1,at:{cap:9000}},{mode:'paper',side:'sell',mint:B,time:4,price:1.2,qty:5,fee:.1,reason:'profit'});
  assert.deepEqual(learnView({paper:b}).journal.rows.map(r=>r.why),['reached the +20% target','reached the +8% target']);
  const h={...S.book(100),rules:WIDE};h.pos={mint:A,price:1e-4,qty:5e4,cost:5,time:Date.now()};assert.ok(Math.abs(report(h,[row(A,{sell:.985e-4})],{up:true}).open-(4.925*.99-.02-5))<1e-9);
});
test('A11. Smart wallets on: a bigger coin that a followed wallet bought is let through, any other one is not',async()=>{
  const {smartRule,smartApprove}=await import('../zone.mjs'),rule=smartRule([{name:'x',address:B}],[],m=>m===A?2:0),ok=smartApprove(async()=>true,true,true);
  assert.equal(rule.rest(A),null);assert.match(rule.rest(B),/no wallet you follow/);assert.equal(await ok(rule.mark(row(A))),true);assert.equal(await ok(rule.mark(row(B))),false);
  assert.match(src('runner.mjs'),/smartRule\(list,\[\],live\?null:follow\.count\)/);
});
// What two independent reviewers found in the change.
const small=(b,n,win,from=0)=>{for(let i=0;i<n;i++)trade(b,A,9000,win,from+i*10);};
test('V1. losses with bigger coins keep real money locked too, whatever the small coins earned',()=>{
  const b=S.book(100);small(b,210,true);assert.equal(realGate({paper:b},0).ok,true);for(let i=0;i<900;i++)trade(b,B,1e5,false,1e6+i*10);assert.equal(S.liveGate(b,0).ok,false);const g=realGate({paper:b},0);assert.equal(g.ok,false);assert.match(g.reason,/net/i);
});
test('V2. your own coins and those of the AI account keep their quick look when the copies hold many others',async()=>{
  const real=Date.now;let now=real();Date.now=()=>now;try{for(const n of [0,3,9,12]){
    const mine=[1,2,3].map(i=>id(i+20)),others=Array.from({length:n},(_,i)=>id(i+40)),at=[];
    const m=createMarket({held:()=>[...others,...mine],main:()=>mine,seek:()=>true,ask:async()=>[],dex:async l=>l.map(x=>row(x,{pair:'p',priceAt:now-20000})),offer:async q=>{at.push([now,2,q.mint]);return {buy:{price:1.01e-4},sell:{price:.99e-4}};},bid:async q=>{at.push([now,1,q.mint]);return .99e-4;}});
    let gap=0,none=0;for(let i=0;i<300;i++){now+=1000;await m.round();if(i>30)for(const x of mine){const q=m.quote(x);if(!q?.sell)none++;else gap=Math.max(gap,now-q.at);}}
    for(const [t] of at)assert.ok(at.filter(x=>x[0]>=t&&x[0]<t+10000).reduce((a,x)=>a+x[1],0)<=10);
    assert.equal(none,0,n+' others');assert.ok(gap<=7000,n+' others: '+gap);if(n)assert.ok(at.some(x=>x[2]===others.at(-1)&&x[0]>now-120000),'the others get what is left');
  }}finally{Date.now=real;}
});
test('V3. the 20 different traders are asked for in every account, also in the copy without the AI',async()=>{
  const infos=n=>[{id:A,decimals:6,mcap:1e5,usdPrice:1e-4,name:'x',stats5m:{numTraders:n,numNetBuyers:9,liquidityChange:9},audit:{mintAuthorityDisabled:true,freezeAuthorityDisabled:true,topHoldersPercentage:9}}];
  const real=Date.now;let now=real();Date.now=()=>now;try{for(const [n,want] of [[4,/20 different traders/],[25,null]]){const m=createMarket({ask:async()=>infos(n),dex:async l=>l.map(x=>row(x,{pair:'p'})),offer:async()=>({buy:{price:1e-4},sell:{price:1e-4}})});
    for(let i=0;i<40;i++){now+=1000;await m.round();}const v=m.safetyOf(A).verdict;if(want)assert.match(v,want);else assert.equal(v,null);}}finally{Date.now=real;}
});
test('V4. an old small coin with its small pool is not sold as "liquidity is gone"; a pool that is really empty is',async()=>{
  const real=Date.now;let now=real();Date.now=()=>now;try{for(const [liq,want] of [[9000,undefined],[300,'liquidity is gone']]){const m=createMarket({held:()=>[A],ask:async()=>[],dex:async l=>l.map(x=>row(x,{pair:'p',cap:1e4,liq,priceAt:now}))});for(let i=0;i<60;i++){now+=1000;await m.round();}assert.equal(m.safetyOf(A).exit,want);}}finally{Date.now=real;}
});
test('V5. the counts on every card begin with the new rules; the journal stays whole',async()=>{
  const {learnView}=await import('../learn.mjs'),b=S.book(100);small(b,60,false,1000);const state={paper:b,big:{since:1e6}};
  let l=learnView(state);assert.equal(l.learned.closed,0);assert.deepEqual(l.learned.tips,[]);assert.equal(l.journal.closed,60);assert.equal(pageGate(state,0).closes,0);assert.equal(pageGate(state,0).other,true);
  trade(b,A,1e5,true,2e6);l=learnView(state);assert.equal(l.learned.closed,1);assert.equal(pageGate(state,0).closes,1);assert.match(src('runner.mjs'),/times:closedTrades\(sinceMove\(state\)\)/);
});
test('V6. Stop is not an outage, and without a SOL price nothing pretends to work',()=>{
  const b={...S.book(100),rules:WIDE},f={up:false,big:true,mints:9,lastMsgAt:1,why:()=>null};
  assert.match(feedLine({...f,idle:true}),/^Stopped/);assert.doesNotMatch(feedLine({...f,idle:true})+picks(b,[],{...f,idle:true}).why,/down/i);
  assert.match(feedLine({...f,up:true,noSol:true}),/^FEED DOWN.*SOL/);assert.match(picks(b,[row(A)],{...f,up:true,noSol:true}).why,/SOL price/);
  assert.match(src('runner.mjs'),/idle:!running/);assert.match(src('runner.mjs'),/noSol:/);
});
test('V7. the words on the cards: what opens real money, the $61 a day, the 10 minutes, the book in use',async()=>{
  const {setupView}=await import('../setup.mjs'),{ruleOf}=await import('../serviceRules.mjs'),{smartEdit}=await import('../zone.mjs'),{portfolioView}=await import('../portfolio.mjs');
  const v=o=>setupView({running:true,ownerSet:true,pw:'ok',aiFrom:'server',jup:'ok',botWallet:'unset',tradingLive:false,gate:{ok:false,closes:60,net:-42},...o}),say=(rows,id)=>rows.find(r=>r.id===id).say;
  const r=v({practice:{closes:30,net:5,other:true}});assert.match(say(r,'trades'),/^30 /);assert.match(say(r,'real'),/old rules/);assert.doesNotMatch(say(r,'real'),/opens after/);assert.match(say(v({}),'real'),/opens after 200/);
  assert.match(ruleOf('risk'),/-\$61 a day/);assert.match(smartEdit({on:false,list:[{}]},{on:true}).say,/10 minutes/);const off=smartEdit({on:true,list:[{}]},{on:false}).say;assert.match(off,/helps a coin/);
  const p=src('deskpage.mjs');assert.doesNotMatch(p,/bought it in the last 5 minutes|\+20\/-8 = sell|of 200 to unlock real/);
  const b=S.book(100);b.pos={mint:A,price:1e-4,qty:5e4,cost:5,time:1};assert.ok(Math.abs(portfolioView({paper:b}).position.takeProfit-1.08e-4)<1e-9);
});
test('V8. the first prices are asked for as soon as the first list is there',async()=>{
  const real=Date.now;let now=real(),n=0;Date.now=()=>now;try{const m=createMarket({ask:async()=>[{id:A,decimals:6,mcap:1e5,usdPrice:1e-4}],dex:async l=>{n++;return l.map(x=>row(x,{pair:'p'}));}});for(let i=0;i<3;i++){now+=1000;await m.round();}assert.ok(n>=1&&m.status().up);}finally{Date.now=real;}
});
test('V9. every switch to real money asks the strict lock; the count for the page opens nothing, also with a lowered limit',()=>{
  const r=src('runner.mjs');assert.equal(r.match(/pageGate/g).length,3,'the import, the status and the cards');assert.doesNotMatch(r,/botGate\((?!realGate\(state,)/);
  assert.match(r,/nextMode\(\{live,armedOk:!!armed\(env\),gate:realGate\(state,/);assert.match(r,/nextBot\(\{bot:botOn,armedOk:botArmed,gate:botGate\(realGate\(state,/);assert.match(r,/const g=realGate\(state,Math\.max/);
});
test('V10. one strange row with a tiny size, price and pool does not sell a coin',async()=>{
  const real=Date.now;let now=real(),k=0;Date.now=()=>now;try{const b=S.book(100);b.pos={mint:A,price:1e-4,qty:5e4,cost:5,time:now};
    const m=createMarket({held:()=>[A],ask:async()=>[],onPrice:x=>exitFromTrade(b,m,x,()=>true,WIDE,true),dex:async l=>l.map(x=>row(x,{pair:'p',priceAt:now,...(++k===4?{cap:1000,price:1e-6,liq:400}:{})}))});
    for(let i=0;i<90;i++){now+=1000;await m.round();}assert.ok(k>5);assert.equal(b.log.length,0);}finally{Date.now=real;}
});
test('V11. coins of the copies get a live price now and then, also while many new coins wait',async()=>{
  const real=Date.now;let now=real();Date.now=()=>now;const infos=l=>l.map(x=>({id:x,decimals:6,mcap:1e5,usdPrice:1e-4,name:'x',stats5m:{numTraders:30,numNetBuyers:9,liquidityChange:9},audit:{mintAuthorityDisabled:true,freezeAuthorityDisabled:true,topHoldersPercentage:9}}));
  try{for(const [own,n] of [[0,4],[0,8],[3,8],[6,8]]){const mine=Array.from({length:own},(_,i)=>id(i+20)),news=Array.from({length:n},(_,i)=>id(i+60)),at=[];let ready=0,gap=0;
    const m=createMarket({held:()=>[...mine,B],main:()=>mine,seek:()=>own<6,ask:async()=>infos([...news,...mine,B]),dex:async l=>l.map(x=>row(x,{pair:'p',priceAt:now-20000})),offer:async q=>{at.push([now,2,q.mint]);return {buy:{price:1.01e-4},sell:{price:.99e-4}};},bid:async q=>{at.push([now,1,q.mint]);return .99e-4;}});
    for(let i=0;i<300;i++){now+=1000;await m.round();if(i>60){ready+=news.some(x=>m.safetyOf(x).verdict===null);for(const x of mine)gap=Math.max(gap,now-m.quote(x).at);}}
    const seen=[...at.filter(x=>x[2]===B).map(x=>x[0]),now],most=Math.max(...seen.slice(1).map((t,i)=>t-seen[i]));assert.ok(most<=40000,own+': '+most);assert.ok(own===6?!news.some(x=>at.some(y=>y[2]===x)):ready>60,'new coins can be bought: '+ready);assert.ok(gap<=(own===6?11000:7000),'own '+gap);
    for(const [t] of at)assert.ok(at.filter(x=>x[0]>=t&&x[0]<t+10000).reduce((a,x)=>a+x[1],0)<=10);
  }}finally{Date.now=real;}
});
test('V13. a coin only the copies hold is never left without a price for long, whatever the clock says when it starts',async()=>{
  const real=Date.now;let now;Date.now=()=>now;const infos=l=>l.map(x=>({id:x,decimals:6,mcap:1e5,usdPrice:1e-4,name:'x',stats5m:{numTraders:30,numNetBuyers:9,liquidityChange:9},audit:{mintAuthorityDisabled:true,freezeAuthorityDisabled:true,topHoldersPercentage:9}}));
  try{for(const off of [0,2,13,26])for(const [own,n] of [[0,8],[3,8]]){now=1798000020000+off*1000;const mine=Array.from({length:own},(_,i)=>id(i+20)),news=Array.from({length:n},(_,i)=>id(i+60)),at=[];let ready=0;
    const m=createMarket({held:()=>[...mine,B],main:()=>mine,seek:()=>true,ask:async()=>infos([...news,...mine,B]),dex:async l=>l.map(x=>row(x,{pair:'p',priceAt:now-20000})),offer:async q=>{at.push([now,2,q.mint]);return {buy:{price:1.01e-4},sell:{price:.99e-4}};},bid:async q=>{at.push([now,1,q.mint]);return .99e-4;}});
    for(let i=0;i<300;i++){now+=1000;await m.round();if(i>60)ready+=news.some(x=>m.safetyOf(x).verdict===null);}
    const seen=[...at.filter(x=>x[2]===B).map(x=>x[0]),now],most=Math.max(...seen.slice(1).map((t,i)=>t-seen[i]));assert.ok(most<=40000,off+' '+own+': '+most);assert.ok(ready>60,off+' '+own+': new coins can still be bought, '+ready);
    for(const [t] of at)assert.ok(at.filter(x=>x[0]>=t&&x[0]<t+10000).reduce((a,x)=>a+x[1],0)<=10,'10 questions in 10 seconds at most');
  }}finally{Date.now=real;}
});
test('V12. old AI money is not taken off the new rules, and an open lock is not called locked',async()=>{
  const {goalsView}=await import('../goals.mjs'),state={paper:S.book(100),ai:{total:40,spent:0,log:[]}};moveUp(state,1000);trade(state.paper,A,1e5,true,2000);
  assert.ok(pageGate(state,40).net>0);assert.ok(Math.abs(pageGate(state,41).net-pageGate(state,40).net+1)<1e-9);assert.equal(realGate(state,40).ok,false);
  const g=goalsView({running:true,aiFrom:'server',asked:1,closes:0,net:0,times:[],open:true,fits:true});assert.doesNotMatch(g.steps.at(-1).say,/stays locked/);assert.match(g.steps.at(-1).say,/already open/);
});
