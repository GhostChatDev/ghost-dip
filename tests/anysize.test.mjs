// The owner's choice of 2026-12-25: the size of the coin is the target ($5k to $1M since 2026-12-26), no limit on the liquidity, and X news before a buy. Paper only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as S from '../strategy.mjs';
import {WIDE,createWide,moveUp,wideView} from '../wide.mjs';
import {createMarket,bigRows} from '../market.mjs';
import {createBrain,brainView} from '../brain.mjs';
import {createTeam} from '../team.mjs';
import {testBooks} from '../testbooks.mjs';
import {realGate,sinceMove} from '../lock.mjs';
import {learnView} from '../learn.mjs';
import {ruleOf} from '../serviceRules.mjs';
import {safety} from '../safety.mjs';
import {b58encode} from '../pumplogs.mjs';
const id=n=>b58encode(Buffer.alloc(32,n)),[A,B,C]=[1,2,3].map(id),src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),SOLM='So11111111111111111111111111111111111111112';
const info=(m,o={})=>({id:m,name:'Coin',decimals:6,mcap:1e5,usdPrice:1e-4,liquidity:7000,graduatedAt:'2026-12-25T00:00:00Z',...o,stats5m:{liquidityChange:0,numTraders:40,numNetBuyers:12,...o.stats5m},audit:{mintAuthorityDisabled:true,freezeAuthorityDisabled:true,topHoldersPercentage:20}});
const pair=(m,o={})=>({mint:m,cap:1e5,price:1e-4,native:1e-6,at:Date.now(),fetchedAt:Date.now(),priceAt:Date.now(),priceAge:'known',dex:'pumpswap',pair:'P1',liq:4e4,buys:60,sells:20,change:6,volume:9000,...o});
function world(t,{i={},p={},held=[]}={}){
  const real=Date.now;let now=real();Date.now=()=>now;t.after(()=>{Date.now=real;});const w={i,p,held};
  w.m=createMarket({held:()=>w.held,ask:async()=>[info(A,w.i)],dex:async l=>l.map(m=>pair(m,w.p)),offer:async()=>({buy:{price:(w.p.price??1e-4)*1.01},sell:{price:(w.p.price??1e-4)*.99}})});
  w.sec=async(n=1)=>{for(let k=0;k<n;k++){now+=1000;await w.m.round();}};w.why=()=>safety(w.m.safetyOf(A)).why;return w;
}
const trade=(b,mint,cap,win,time)=>b.log.push({mode:'paper',side:'buy',mint,time,price:1,qty:5,fee:.1,at:{cap}},{mode:'paper',side:'sell',mint,time:time+1,price:win?1.5:.8,qty:5,fee:.1,reason:'time'});

test('N1. coins from $5k to $1M can be bought, whatever is in the pool and without a jump of it',async t=>{
  assert.deepEqual([WIDE.capMin,WIDE.capMax],[5000,1000000]);assert.equal(S.RULES.capMin,8000,'real money keeps its own');
  for(const cap of [5100,11500,45000,4.9e5,9.9e5]){const o={mcap:cap,usdPrice:cap/1e9},w=world(t,{i:o,p:{cap,price:cap/1e9,liq:900}});await w.sec(25);assert.equal(w.why(),null,String(cap));assert.ok(S.eligible(w.m.quote(A),WIDE));assert.equal(S.eligible({...w.m.quote(A),cap:4999},WIDE),false);}
  const w=world(t,{i:{stats5m:{numNetBuyers:2}}});await w.sec(25);assert.match(w.why(),/more buyers than sellers/);
});
test('N2. a small pool is not "gone": only a pool that lost most of its money sells the coin',async t=>{
  const w=world(t,{p:{liq:2500},held:[A]});await w.sec(40);assert.equal(w.m.safetyOf(A).exit,undefined);
  w.p={liq:1500};await w.sec(40);assert.equal(w.m.safetyOf(A).exit,undefined,'a normal change');
  w.p={liq:300};await w.sec(25);assert.equal(w.m.safetyOf(A).exit,'liquidity is gone');
});
test('N3. a pump.fun coin without a pool yet has a price; one that moved to a pool never gets the old price',async t=>{
  const r=(dexId,o={})=>({chainId:'solana',dexId,pairAddress:dexId,baseToken:{address:A},quoteToken:{address:SOLM},marketCap:14000,priceUsd:'0.000014',priceNative:'0.0000001',txns:{m5:{buys:30,sells:3}},volume:{m5:900},priceChange:{m5:4},...o}),api=l=>async()=>({ok:true,headers:{get:()=>'0'},json:async()=>l});
  assert.equal((await bigRows([A],api([r('pumpfun')])))[0].curve,true);const both=await bigRows([A],api([r('pumpfun',{liquidity:{usd:9e9}}),r('pumpswap',{liquidity:{usd:50}})]));assert.deepEqual([both.length,both[0].dex],[1,'pumpswap']);
  assert.equal((await bigRows([A],api([r('meteora')]))).length,0,'another pool that does not say what is in it');
  const c={curve:true,dex:'pumpfun',liq:0,cap:14000,price:1.4e-5},i={mcap:14000,usdPrice:1.4e-5,graduatedAt:undefined};const w=world(t,{i,p:c});await w.sec(25);assert.equal(w.why(),null);assert.equal(w.m.quote(A).liq,7000,'as Jupiter counts it');
  const g=world(t,{i:{...i,graduatedAt:'2026-12-25T00:00:00Z'},p:c});await g.sec(25);assert.equal(g.m.quote(A),null);
});
test('N4. the count starts again for the new rules, once; your money and trades stay',()=>{
  const state={paper:S.book(100),ai:{total:3,spent:0,log:[]},big:{since:50,aiFrom:1},tests:{since:50,aiFrom:0,books:{'+30/-10':S.book(80)}},brain:{v:2,since:50,book:{...S.book(97),log:[{mint:A}]},picks:[],usd:1}};trade(state.paper,A,9e4,true,60);
  moveUp(state,100);assert.equal(state.big.since,100);assert.equal(state.big.first,50);assert.equal(state.big.aiFrom,3);assert.equal(state.paper.log.length,2);assert.equal(state.tests,undefined);assert.equal(wideView(state).now.closed,0);
  createBrain({state,market:null});assert.equal(state.brain,undefined);assert.deepEqual(state.past.map(p=>p.key),['tests','brain']);assert.equal(state.past[1].book.log.length,1);testBooks(state,0);const n=JSON.stringify(state);moveUp(state,200);assert.equal(JSON.stringify(state),n);
  trade(state.paper,A,2e4,true,150);assert.equal(sinceMove(state).length,2);const fresh={paper:S.book(100)};moveUp(fresh,7);assert.deepEqual([fresh.big.since,fresh.big.first],[7,7]);
});
test('N5. real money stays locked: practice trades by the new rules never count, also in coins of the size it trades itself',()=>{
  const state={paper:S.book(100),big:{v:2,since:100,first:50}};for(let i=0;i<210;i++)trade(state.paper,A,12000,true,1000+i*10);assert.equal(S.liveGate(state.paper,0).ok,true,'why the lock is needed');
  assert.deepEqual([realGate(state,0).ok,realGate(state,0).closes],[false,0]);state.paper.log=[];for(let i=0;i<3;i++)trade(state.paper,A,12000,true,i*10);trade(state.paper,A,12000,true,70);assert.equal(realGate(state,0).closes,3,'only those of before the first move');
});
test('N6. what we learned has the new sizes, and says why it sold by the rules of its own day',()=>{
  const state={paper:S.book(100),big:{v:2,since:100,first:50}};trade(state.paper,A,12000,true,10);trade(state.paper,B,12000,true,200);trade(state.paper,C,4e5,true,300);
  const v=learnView(state);assert.deepEqual(v.journal.rows.map(r=>r.why),['5 minutes were over','5 minutes were over','10 minutes were over']);assert.deepEqual(v.learned.groups.find(g=>g.id==='cap').rows.map(r=>r.name),['$11k to $30k','$300k to $500k']);
});
test('N7. no text speaks of the old size, the liquidity limit or a jump any more',()=>{
  assert.match(ruleOf('scan'),/\$5k–1M/);for(const f of ['deskpage.mjs','serviceRules.mjs','wide.mjs','team.mjs','autopilot.mjs','RENDER.md'])assert.doesNotMatch(src(f),/\$60k|\$300k|\$20k|liquidity (is )?jumping/,f);
  const state={paper:S.book(100)};moveUp(state,1);assert.match(wideView(state).rules.now,/\$5k to \$1M/);assert.match(wideView(state).rules.now,/any liquidity/);
});
test('N11. no question ever searches X or the web, however many coins are bought; the day limit stays',async t=>{
  const real=Date.now;let now=Date.parse('2026-12-25T02:00:00Z');Date.now=()=>now;t.after(()=>{Date.now=real;});const st={},ai={spent:0,total:0,log:[],limit:.03,day:S.day()},sent=[];let open=[];
  const team=createTeam({st,ai,key:()=>'k',now:()=>now,held:()=>open,sold:()=>null,facts:()=>({price:1,name:'x',start:{},now:{}}),api:async(u,o)=>{sent.push(JSON.parse(o.body));return {ok:true,json:async()=>({usage:{cost:.002},choices:[{message:{content:'{"act":"HOLD"}'}}]})};}});
  for(let n=10;n<40;n++){open=[{mint:id(n),time:now-4000,price:1}];team.turn();for(let k=0;k<8;k++)await new Promise(r=>setImmediate(r));now+=6000;}
  assert.ok(sent.length>=4&&sent.length<=8,'asked '+sent.length);assert.ok(sent.every(b=>!b.plugins&&!/x_search|web/.test(JSON.stringify(b))));assert.ok(ai.spent<=.03);
});
test('N12. the worker gives Ghost Dip the word of its models, and the page speaks of no search on X',()=>{
  assert.match(src('runner.mjs'),/news:mint=>brain\.news\(mint\)/);assert.doesNotMatch(src('deskpage.mjs'),/'On X: '|looks on X|look on X/);
});
// A sudden pump.
test('P1. a sudden pump is seen: the price against the lowest of the last 2 minutes; a slow rise is none',async t=>{
  const w=world(t);await w.sec(25);assert.ok(Math.abs(w.m.rise(A))<1);w.p={price:1.14e-4,cap:1.14e5};w.i={usdPrice:1.14e-4,mcap:1.14e5};await w.sec(12);assert.ok(w.m.rise(A)>=10);await w.sec(140);assert.ok(w.m.rise(A)<3,'it is over');assert.equal(w.m.rise(B),0);
});
// What the review found.
test('R2. seven held coins still have a price all the time',async()=>{
  const real=Date.now;let now=real();Date.now=()=>now;try{const mine=Array.from({length:7},(_,i)=>id(i+20)),m=createMarket({held:()=>mine,ask:async()=>[],dex:async l=>l.map(x=>pair(x,{priceAt:now-25000})),offer:async()=>({buy:{price:1.01e-4},sell:{price:.99e-4}}),bid:async()=>.99e-4});
    let worst=0;for(let i=0;i<200;i++){now+=1000;await m.round();if(i>40)for(const x of mine){const q=m.quote(x);worst=Math.max(worst,q?now-q.priceAt:99999);}}assert.ok(worst<=11000,'oldest '+worst);}finally{Date.now=real;}
});
test('R3. a nearly empty pool is not bought, so it is not sold again a second later',async t=>{const w=world(t,{p:{liq:450}});await w.sec(25);assert.match(w.why(),/almost nothing in its pool/);});
test('R5. two sources with other prices are no pump',async t=>{const w=world(t,{p:{price:1e-4}});await w.sec(25);assert.ok(w.m.rise(A)<3);const x=world(t,{i:{usdPrice:.87e-4},p:{price:1e-4}});await x.sec(60);assert.ok(x.m.rise(A)<3,'rise '+x.m.rise(A));});
test('R6. a coin that waits for the X check keeps its live price',async()=>{
  const real=Date.now;let now=real();Date.now=()=>now;try{const all=Array.from({length:30},(_,i)=>id(i+20)),m=createMarket({waiting:x=>x===all[7],ask:async()=>all.map(x=>info(x)),dex:async l=>l.map(x=>pair(x)),offer:async()=>({buy:{price:1.01e-4},sell:{price:.99e-4}})});
    let ok=0;for(let i=0;i<90;i++){now+=1000;await m.round();if(i>=30&&m.safetyOf(all[7]).verdict===null)ok++;}assert.ok(ok>=45,ok+' of 60 seconds');}finally{Date.now=real;}
});
test('R7. a trade of an AI account that was put away is closed on the page',()=>{
  const st={rows:[{mint:A,at:1,who:'ai',start:{liquidityUsd:9000}},{mint:B,at:2,who:'ai',start:{liquidityUsd:9000}},{mint:C,at:3,who:'ai',start:{liquidityUsd:9000}}]};
  createTeam({st,ai:{spent:0,total:0,log:[],limit:1,day:S.day()},key:()=>'k',held:()=>[{mint:B,time:2,who:'ai'}],sold:r=>r.mint===C?{at:5,pct:1}:null,facts:()=>null});assert.deepEqual(st.rows.map(r=>r.done?.why??null),['the account started again',null,null]);
});
test('R8. the page says what limits remain: the cost of buying and selling, and when the models do not answer',()=>{const p=src('deskpage.mjs');assert.match(p,/over 3% to buy and sell again/);assert.match(p,/AI cannot answer, the rules decide alone/);assert.match(src('runner.mjs'),/waiting:mint=>brain\.waits\(mint\)/);});
