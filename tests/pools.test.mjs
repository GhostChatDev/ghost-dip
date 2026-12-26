// The pool practice (pools.mjs): practice money put into trading pools for a share of the fees. Paper only; nothing here signs or sends anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {POOL,CALM,feeRate,why,dailyYield,valueRatio,createPools,poolsView} from '../pools.mjs';
import {SOL_USD} from '../bigrules.mjs';
import {b58encode} from '../pumplogs.mjs';
import {watchView} from '../watch.mjs';
import {createMarket} from '../market.mjs';

const id=n=>b58encode(Buffer.alloc(32,n)),[A,B,C,D,E]=[11,12,13,14,15].map(id),pairOf=m=>id(100+[A,B,C,D,E].indexOf(m));
const SOL='So11111111111111111111111111111111111111112',USDC='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-6,(m??'')+' '+a+' is not '+b);
const DAY=86400000,T0=Date.UTC(2026,11,25,20);
// One DEX Screener row. yield a day = 0.2% x volume of 24 h / liquidity.
const row=(mint,{pair=pairOf(mint),dex='pumpswap',labels,quote=SOL,native=1e-6,sol=61,liq=50000,vol24=500000,vol6=vol24/4,vol5=0,ch6=0,ch24=0,cap=200000,born=T0-10*DAY}={})=>
  ({chainId:'solana',dexId:dex,labels,pairAddress:pair,baseToken:{address:mint},quoteToken:{address:quote},priceNative:String(native),priceUsd:String(native*sol),liquidity:{usd:liq},volume:{m5:vol5,h6:vol6,h24:vol24},priceChange:{h6:ch6,h24:ch24},marketCap:cap,pairCreatedAt:born});
const calmRow=(o={})=>row('So11111111111111111111111111111111111111112',{pair:CALM,dex:'raydium',quote:USDC,native:61,sol:1,liq:9e6,vol24:1.2e6,...o});
// A made-up market. rows = DEX Screener's answers by pair; offers = what Jupiter pays back of a dollar (there and back).
function world({rows={},rt=.99,fail=false,state={}}={}){
  const w={now:T0,state,rows:{[CALM]:calmRow(),...Object.fromEntries(Object.entries(rows).map(([m,o])=>[pairOf(m),row(m,o)]))},asked:[],offers:0,rt,fail,on:true};
  w.set=(m,o)=>{w.rows[pairOf(m)]=row(m,o);};
  const ask=async url=>{w.asked.push(url);if(w.fail)throw Error('down');const last=url.split('/').pop().split(',');
    return url.includes('/latest/dex/pairs/')?{pairs:last.map(p=>w.rows[p]).filter(Boolean)}:Object.values(w.rows).filter(r=>last.includes(r.baseToken.address));};
  const offer=async(q)=>{w.offers++;w.atOffer?.();if(w.gate!==undefined){if(w.gate<=0)return undefined;w.gate--;}if(w.silent?.has(q.mint))return false;return w.rt<.97||w.refuse?.has(q.mint)?null:{buy:{price:q.price},sell:{price:q.price*w.rt}};};
  const coins=()=>[...new Set(Object.values(w.rows).map(r=>r.baseToken.address))].filter(m=>m!==SOL);
  w.pools=createPools({state:w.state,coins,ask,offer,now:()=>w.now,on:()=>w.on});
  w.run=async(minutes,step=1)=>{for(let i=0;i<minutes;i+=step){w.now+=step*60000;await w.pools.tick();}};
  w.held=()=>w.state.pools.open.filter(p=>!p.calm).map(p=>p.mint).sort();
  return w;
}

test('P1. the sizes: 4 SOL of practice money, 1 SOL a pool, 3 small-coin pools and the calm SOL/USDC one',()=>{
  near(POOL.stake,SOL_USD);near(POOL.start,4*SOL_USD);assert.equal(POOL.slots,3);assert.equal(CALM,'58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2');
});
test('P2. what a share is worth: a full-range pool moves with the square root of the price',()=>{
  const p={native0:1e-6,quote0:61};
  near(valueRatio(p,{native:2e-6,quoteUsd:61}),Math.SQRT2,'the coin doubles');near(valueRatio(p,{native:1e-6,quoteUsd:122}),2,'SOL doubles, the coin with it');
  near(valueRatio(p,{native:5e-7,quoteUsd:61}),Math.SQRT1_2,'the coin halves: 29% gone');near(valueRatio(p,{native:1e-8,quoteUsd:61}),.1,'-99%: 90% gone');
  near(valueRatio({native0:61,quote0:1},{native:73.81,quoteUsd:1}),1.1,'SOL/USDC, SOL up 21%');
});
test('P3. the fee share that goes to people who put money in, and what a pool pays a day',()=>{
  assert.equal(feeRate({dex:'pumpswap',mint:'x'+'pump',cap:200000,solUsd:61}),.002);
  assert.equal(feeRate({dex:'pumpswap',mint:'x'+'pump',cap:20000,solUsd:61}),.0002,'a pump coin under 420 SOL pays almost nothing');
  assert.equal(feeRate({dex:'raydium',labels:[]}),.0022);assert.equal(feeRate({dex:'raydium',labels:['CPMM']}),.002);
  for(const r of [{dex:'raydium',labels:['CLMM']},{dex:'meteora',labels:['DLMM']},{dex:'orca',labels:['wp']},{dex:'pumpfun'}])assert.equal(feeRate(r),null,JSON.stringify(r));
  near(dailyYield({vol6:100000,vol24:500000,liq:50000},.002),.016,'the last 6 hours count, when they are quieter than the day');near(dailyYield({vol6:400000,vol24:500000,liq:50000},.002),.02);
});
test('P4. which pools it may join, and why not',()=>{
  const ok=o=>why({mint:A,pair:pairOf(A),dex:'pumpswap',quote:SOL,native:1e-6,quoteUsd:61,solUsd:61,liq:50000,vol5:0,vol6:125000,vol24:500000,ch6:0,ch24:0,cap:200000,born:T0-10*DAY,...o},T0);
  assert.equal(ok({}),null);assert.equal(ok({ch6:-20,ch24:-35}),null,'an ordinary bad day is no free fall');assert.equal(ok({ch6:40,ch24:80}),null);
  for(const [o,re] of [[{dex:'meteora'},/pool type/],[{quote:id(9)},/SOL/],[{born:T0-3600000},/1 day/],[{born:null},/1 day/],[{liq:19000},/too little money/],[{vol24:40000,vol6:40000},/too little trading/],[{ch24:-41},/falling/],[{ch6:-26},/falling/],[{ch24:101},/jumping/],[{ch6:61},/jumping/],[{vol24:100000,vol6:25000},/pays too little/],[{native:0},/no price/]])assert.match(ok(o)??'',re,JSON.stringify(o));
});
test('P5. the first look joins the calm pool and the 3 best-paying pools, 1 SOL each, and pays to get in',async()=>{
  const w=world({rows:{[A]:{vol24:600000},[B]:{vol24:900000},[C]:{vol24:700000},[D]:{vol24:800000},[E]:{vol24:40000}}});
  await w.run(1);assert.deepEqual(w.held(),[B,C,D].sort(),'the three that pay most');assert.equal(w.state.pools.open.length,4);near(w.state.pools.cash,0);
  // Half of the money is swapped into the coin: 1% and half the gap between buying and selling for a small coin, about 0.1% for SOL into dollars.
  for(const p of w.state.pools.open){const half=POOL.stake/2;near(p.cost,half*(p.calm?.001:.015)+.02,p.mint);near(p.inPool,POOL.stake-p.cost);}
});
test('P6. no fair price offer, no join',async()=>{
  const w=world({rows:{[A]:{}},rt:.9});await w.run(10);assert.deepEqual(w.held(),[]);assert.equal(w.state.pools.open.length,1,'the calm pool needs no offer');
});
test('P7. fees come from the trading in the pool, by our share of it',async()=>{
  const w=world({rows:{[A]:{}}});await w.run(1);const p=w.state.pools.open.find(x=>x.mint===A);near(p.fees,0);
  w.set(A,{vol5:1000,liq:40000,vol24:500000});await w.run(5);const v=p.inPool;near(p.fees,.002*1000*v/(40000+v),'5 minutes of $1,000 trading');
  w.fail=true;await w.run(30);const f=p.fees;w.fail=false;await w.run(1);assert.ok(p.fees-f<=.002*1000*v/(40000+v)+1e-9,'no price for half an hour: at most 5 minutes are counted');
});
test('P8. it leaves when the coin falls 20%, books what really happened, and stays away for a day',async()=>{
  const w=world({rows:{[A]:{}}});await w.run(1);w.set(A,{native:7e-7,vol5:500});await w.run(1);
  assert.deepEqual(w.held(),[]);const d=w.state.pools.done[0];assert.match(d.why,/fell/);
  near(d.price,d.inPool*(Math.sqrt(.7)-1));near(d.net,d.fees+d.price-d.cost);near(w.state.pools.cash,3*POOL.stake+d.net,'two places still free, and what came back from this one');assert.ok(d.cost>POOL.stake*.01,'in and out');
  w.set(A,{});await w.run(60,5);assert.deepEqual(w.held(),[],'not the same coin again today');w.now+=DAY;await w.run(5);assert.deepEqual(w.held(),[A]);
});
test('P9. it leaves after a 50% rise, when others pull their money out, and when the trading dries up; one bad price sells nothing',async()=>{
  for(const [o,re] of [[{native:1.6e-6},/rose/],[{liq:20000},/pulled out/]]){const w=world({rows:{[A]:{}}});await w.run(1);w.set(A,o);await w.run(2);assert.deepEqual(w.held(),[],String(re));assert.match(w.state.pools.done[0].why,re);}
  const q=world({rows:{[A]:{}}});await q.run(1);q.set(A,{vol24:20000,vol6:5000});await q.run(7*60,10);assert.match(q.state.pools.done[0]?.why??'',/dried up/);
  const g=world({rows:{[A]:{}}});await g.run(1);g.set(A,{native:1e-5});await g.run(1);g.set(A,{});await g.run(1);assert.deepEqual(g.held(),[A],'a price 10 times off for one look is not believed');
});
test('P10. it moves to another pool only after a day, and only when that one pays twice as much',async()=>{
  const w=world({rows:{[A]:{vol24:500000},[B]:{vol24:490000},[C]:{vol24:480000}}});await w.run(1);assert.deepEqual(w.held(),[A,B,C].sort());
  w.set(D,{vol24:3000000});await w.run(23*60,60);assert.deepEqual(w.held(),[A,B,C].sort(),'not in the first day');await w.run(2*60,30);
  assert.ok(w.held().includes(D),'moved');assert.equal(w.held().length,3);assert.match(w.state.pools.done[0].why,/better pool/);
  const n=world({rows:{[A]:{},[B]:{},[C]:{}}});await n.run(1);n.set(D,{vol24:900000});await n.run(2*DAY/60000,60);assert.ok(!n.held().includes(D),'1.8 times is not enough to pay for the move');
});
test('P11. stopped, or a market that does not answer: nothing changes and nothing breaks',async()=>{
  const w=world({rows:{[A]:{}}});w.on=false;await w.run(5);assert.equal(w.state.pools,undefined);assert.equal(w.asked.length,0);
  w.on=true;await w.run(1);const s=JSON.stringify(w.state.pools.open);w.fail=true;await w.run(5);assert.equal(JSON.stringify(w.state.pools.open),s);
});
test('P12. the numbers add up, and a restart goes on where it was',async()=>{
  const w=world({rows:{[A]:{},[B]:{},[C]:{}}});await w.run(1);w.set(A,{native:7e-7,vol5:900});w.set(B,{native:1.2e-6,vol5:900});await w.run(30,5);
  const v=poolsView(w.state,true);near(v.net,v.fees+v.price-v.costs,'net');near(v.value,v.start+v.net,'value');assert.equal(v.done.length,1);assert.equal(v.closed,1);assert.ok(v.open.length>=3);
  const again=world({state:JSON.parse(JSON.stringify(w.state))});again.now=w.now;again.rows=w.rows;await again.run(5);near(poolsView(again.state,true).start,POOL.start);assert.ok(poolsView(again.state,true).fees>=v.fees);
  assert.equal(poolsView({},true),null,'nothing to show before the first look');
});
test('P13. the worker: practice only, never with real money on; the page says a pool is not safe',()=>{
  const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),r=src('runner.mjs'),p=src('deskpage.mjs');
  assert.match(r,/createPools\(\{state,[^\n]*on:\(\)=>running&&!live&&!botOn/);assert.match(r,/setInterval\(\(\)=>\{void pools\.tick\(\)/);assert.match(r,/pools:live\|\|botOn\?null:poolsView\(state,running\)/);
  assert.match(p,/id="poolcard"/);assert.match(p,/A pool is not safe: if the coin falls, your share falls too\./);
  assert.doesNotMatch(src('pools.mjs'),/sendTransaction|signTransaction|SECRET|(wallet|botkey|botmode|botrun|usdc|usdcbot|mode)\.mjs/i,'no real-money module');
});
test('P14. visitors see the pool practice as numbers and coin addresses only, and only when there is one',()=>{
  const s={mode:'paper',running:true,runFor:1,at:1,cash:1,start:1,closed:0,wins:0,losses:0,today:0,open:0,realized:0,curve:[],positions:[],learn:{journal:{rows:[]}}};
  assert.ok(!('pools' in watchView(s)));
  const v=watchView({...s,pools:{start:244,value:240,net:-4,fees:1,price:-3,costs:2,closed:1,hidden:'ZZ1',open:[{mint:A,calm:false,since:1,value:60,fees:.1,net:-1,perDay:.02,pair:'ZZ2'}],done:[{mint:B,in:1,out:2,fees:.1,price:-1,cost:1,net:-1.9,why:'the coin fell 30%',hidden:'ZZ3'}]}});
  assert.equal(v.pools.net,-4);assert.equal(v.pools.open[0].mint,A);assert.equal(v.pools.done[0].why,'the coin fell 30%');assert.doesNotMatch(JSON.stringify(v),/ZZ/);
});
test('P15. the coins it may look at: the ones the market knows that cannot be printed or frozen',async()=>{
  const ok={mintAuthorityDisabled:true,freezeAuthorityDisabled:true};
  const m=createMarket({ask:async()=>[{id:A,decimals:6,mcap:50000,audit:ok},{id:B,decimals:6,mcap:50000,audit:{mintAuthorityDisabled:false,freezeAuthorityDisabled:true}},{id:C,decimals:6,mcap:50000,audit:{mintAuthorityDisabled:true}},{id:D,decimals:6,mcap:5e7,audit:ok},{id:E,decimals:9,mcap:5e7,audit:ok}],dex:async()=>[]});
  await m.round();assert.deepEqual(m.safe().sort(),[A,D].sort(),'also a coin too big for the trading bot: a pool may be worth joining');assert.deepEqual(m.quotes().map(q=>q.mint).includes(D),false);
});
test('P16. a pool is written off only after a whole day of looks without it, never after one look that follows a long stop',async()=>{
  const w=world({rows:{[A]:{}}});await w.run(1);const row0=w.rows[pairOf(A)];
  for(let i=0;i<2;i++){w.now+=2*DAY;delete w.rows[pairOf(A)];await w.run(1);assert.deepEqual(w.held(),[A],'one look without it, after a stop');}
  w.rows[pairOf(A)]=row0;await w.run(1);delete w.rows[pairOf(A)];await w.run(23*60,5);assert.deepEqual(w.held(),[A],'not yet a day');
  await w.run(2*60,5);assert.deepEqual(w.held(),[]);assert.match(w.state.pools.done[0].why,/gone/);
});
test('P17. a row that does not say what is in the pool is not believed, and a sudden drain earns no extra fees',async()=>{
  const w=world({rows:{[A]:{}}});await w.run(1);const p=w.state.pools.open.find(x=>x.mint===A);
  w.set(A,{vol5:20000});delete w.rows[pairOf(A)].liquidity;await w.run(2);assert.deepEqual(w.held(),[A],'not a drain');near(p.fees,0,'and not all the fees');
  w.set(A,{vol5:20000,liq:500});await w.run(1);near(p.fees,.002*20000/5*p.inPool/(50000+p.inPool),'our share of what was in it before');assert.deepEqual(w.held(),[A],'one look is not enough');
  await w.run(1);assert.deepEqual(w.held(),[]);assert.match(w.state.pools.done[0].why,/pulled out/);
});
test('P18. a refused offer rests that coin, and a closed price gate uses nothing up',async()=>{
  const w=world({rows:{[A]:{vol24:900000},[B]:{vol24:800000},[C]:{vol24:700000},[D]:{vol24:600000},[E]:{vol24:500000}}});w.refuse=new Set([A,B,C]);
  for(let i=0;i<4;i++){w.gate=2;await w.run(10);}
  assert.deepEqual(w.held(),[D,E].sort(),'the two that pass are reached');
});
test('P19. it looks at every coin it knows, not only the first 120',async()=>{
  const key=n=>b58encode(Buffer.from([n%256,n>>8,...Array(30).fill(3)])),mints=Array.from({length:200},(_,i)=>key(i+1)),good=mints[189];
  const state={};let now=T0;
  const ask=async url=>url.includes('/latest/dex/pairs/')?{pairs:[calmRow()]}:url.split('/').pop().split(',').filter(m=>m===good).map(m=>row(m,{pair:key(999)}));
  const p=createPools({state,coins:()=>mints,ask,offer:async q=>({buy:{price:q.price},sell:{price:q.price}}),now:()=>now});
  await p.tick();assert.deepEqual(state.pools.open.filter(x=>!x.calm).map(x=>x.mint),[good]);
});
test('P20. moving to a better pool never sells at a price it did not believe',async()=>{
  const w=world({rows:{[A]:{vol24:500000},[B]:{vol24:490000},[C]:{vol24:480000}}});await w.run(1);await w.run(25*60,5);
  w.set(D,{vol24:3000000});w.set(C,{vol24:480000,native:8e-6});await w.run(10,10);
  assert.ok(w.held().includes(C),'the one with the odd price is left alone');for(const d of w.state.pools.done)assert.ok(d.price<=0,'no made-up gain '+d.price);
});
test('P21. the page says what the 20% and 50% are measured against',()=>{
  assert.match(readFileSync(new URL('../deskpage.mjs',import.meta.url),'utf8'),/20% down or 50% up against SOL/);
});
test('P22. a drain earns no extra fees on the second look either, the one that leaves',async()=>{
  const w=world({rows:{[A]:{}}});await w.run(1);const p=w.state.pools.open.find(x=>x.mint===A),each=.002*20000/5*p.inPool/(50000+p.inPool);
  w.set(A,{vol5:20000,liq:500});await w.run(2);assert.match(w.state.pools.done[0].why,/pulled out/);near(w.state.pools.done[0].fees,2*each);
});
test('P23. a pool that says for a whole day nothing of what is in it is left, and shows no yield meanwhile',async()=>{
  const w=world({rows:{[A]:{}}});await w.run(1);w.rows[pairOf(A)].liquidity={usd:0};await w.run(1);
  assert.equal(poolsView(w.state,true).open.find(x=>x.mint===A).perDay,null);await w.run(23*60,5);assert.deepEqual(w.held(),[A],'not yet a day');
  await w.run(2*60,5);assert.deepEqual(w.held(),[]);assert.match(w.state.pools.done[0].why,/what is in it/);
  assert.match(readFileSync(new URL('../deskpage.mjs',import.meta.url),'utf8'),/x\.perDay==null/);
});
test('P24. a price offer that never arrives rests that coin only a short while and holds nothing up',async()=>{
  const w=world({rows:{[A]:{vol24:900000},[B]:{vol24:800000},[C]:{vol24:700000},[D]:{vol24:600000},[E]:{vol24:500000}}});w.silent=new Set([A,B,C]);
  for(let i=0;i<4;i++){w.gate=2;await w.run(10);}assert.deepEqual(w.held(),[D,E].sort());
  w.silent=new Set();delete w.gate;await w.run(30,10);assert.ok(w.held().includes(A),'asked again soon, not after an hour');
  assert.match(readFileSync(new URL('../runner.mjs',import.meta.url),'utf8'),/offer:async q=>\{[^\n]*return o\?fairOffer\(q,o\):false/);
});
test('P25. the calm pool is never left, so it takes a lasting drop as the new amount',async()=>{
  const w=world();await w.run(1);const p=w.state.pools.open.find(x=>x.calm),set=()=>{w.rows[CALM]=calmRow({liq:5e6,vol5:50000});};
  set();await w.run(2);const before=p.fees;await w.run(5);near(p.fees-before,.0022*50000*p.inPool/(5e6+p.inPool),'our share of what is in it now');
});
// TP1 and TP2, the owner's rule of 2026-12-26: half of a coin pool is taken out at 25% up, the rest at 50% up or when it is back at the price it began with.
test('P26. TP1: at 25% up half is taken out, once, and booked; the pool stays open with the other half',async()=>{
  assert.deepEqual([POOL.tp1,POOL.rise,POOL.fall],[.25,.5,.2]);
  const w=world({rows:{[A]:{}}});await w.run(1);const p=w.state.pools.open.find(x=>x.mint===A),cash=w.state.pools.cash,put=p.inPool,cost=p.cost;
  w.set(A,{native:1.24e-6});await w.run(1);assert.equal(p.half??null,null,'24% is not yet TP1');
  w.set(A,{native:1.3e-6});await w.run(3);assert.deepEqual(w.held(),[A]);assert.equal(w.state.pools.done.length,0);
  const got=put/2*Math.sqrt(1.3),out=got/2*(.01+(1-.99)/2)+.02;
  near(p.inPool,put/2);near(p.half.price,got-put/2);near(p.cost,cost+out);near(w.state.pools.cash,cash+got-out,'half of it is back');
  const o=poolsView(w.state,true).open.find(x=>x.mint===A);assert.equal(o.half,true);near(o.price,2*(got-put/2));near(o.net,o.price-o.cost);
});
test('P27. TP2: the rest at 50% up; the finished row holds both halves and the numbers still add up',async()=>{
  const w=world({rows:{[A]:{},[B]:{}}});await w.run(1);const put=w.state.pools.open.find(x=>x.mint===A).inPool;
  w.set(A,{native:1.3e-6,vol5:900});await w.run(1);w.set(A,{native:1.55e-6,vol5:900});await w.run(1);assert.deepEqual(w.held(),[B]);
  const d=w.state.pools.done[0];assert.match(d.why,/TP2/);near(d.inPool,put);near(d.price,put/2*(Math.sqrt(1.3)-1)+put/2*(Math.sqrt(1.55)-1));near(d.net,d.fees+d.price-d.cost);
  const v=poolsView(w.state,true);near(v.net,v.fees+v.price-v.costs);const inside=w.state.pools.open.reduce((n,x)=>n+x.inPool*x.ratio+x.fees,0);near(v.value,w.state.pools.cash+inside,'cash and what is in the pools');assert.equal(v.tp1,1);assert.equal(v.tp2,1);
});
test('P28. after TP1 the rest leaves when the coin is back at the price it began with, and a rise past both targets at once is one leaving',async()=>{
  const w=world({rows:{[A]:{}}});await w.run(1);w.set(A,{native:1.3e-6});await w.run(1);w.set(A,{native:1.01e-6});await w.run(1);assert.deepEqual(w.held(),[A]);
  w.set(A,{native:.99e-6});await w.run(1);assert.deepEqual(w.held(),[]);assert.match(w.state.pools.done[0].why,/back at the price it began with, after TP1/);assert.ok(w.state.pools.done[0].price>0);
  const u=world({rows:{[A]:{}}});await u.run(1);u.set(A,{native:1.6e-6});await u.run(1);const d=u.state.pools.done[0];assert.match(d.why,/TP2/);assert.match(d.why,/rose 60%/);assert.equal(u.state.pools.open.some(x=>x.mint===A),false);assert.equal(poolsView(u.state,true).tp1,1);assert.equal(poolsView(u.state,true).tp2,1,'both were reached');
});
test('P31. stopped in the middle of the price offer that ends a pool: what is saved then has not counted it yet',async()=>{
  for(const [native,half] of [[1.3e-6,false],[1.6e-6,false],[1.6e-6,true]]){
    const w=world({rows:{[A]:{}}});await w.run(1);if(half){w.set(A,{native:1.3e-6});await w.run(1);}
    let snap;w.atOffer=()=>{snap??=JSON.parse(JSON.stringify(w.state));};w.set(A,{native});await w.run(1);w.atOffer=null;
    const again=world({state:snap});again.now=w.now;again.rows=w.rows;await again.run(1);const a=poolsView(w.state,true),b=poolsView(again.state,true);for(const k of ['tp1','tp2','closed'])assert.equal(b[k],a[k],k+' at '+native);
  }
});
test('P32. after TP1 a pool is not given up for a better one when what is left cannot pay for that one',async()=>{
  for(const [cash,moves] of [[0,false],[20,true]]){
    const w=world({rows:{[A]:{},[B]:{},[C]:{}}});await w.run(1);assert.equal(w.held().length,3);w.set(A,{native:1.3e-6});await w.run(1);assert.ok(w.state.pools.open.find(p=>p.mint===A).half,'TP1');
    w.state.pools.cash=cash;w.set(A,{native:1.001e-6,vol24:100000});w.set(D,{vol24:900000});await w.run(26*60,5);
    assert.equal(w.held().includes(D),moves,'cash '+cash);assert.equal(w.held().includes(A),!moves,'cash '+cash);
  }
});
test('P33. TP1 next to the other rules: another reason to leave goes first, fees count for the half that is left, no price offer means the 3% gap, and a pool that is gone keeps what TP1 brought',async()=>{
  const start=async()=>{const w=world({rows:{[A]:{}}});await w.run(1);return [w,w.state.pools.open.find(p=>p.mint===A)];};
  let [w,p]=await start();w.set(A,{native:1.1e-6,liq:20000});await w.run(1);w.set(A,{native:1.3e-6,liq:20000});await w.run(1);assert.match(w.state.pools.done[0].why,/pulled out/);assert.equal(poolsView(w.state,true).tp1,0);
  [w,p]=await start();w.set(A,{native:1.3e-6});await w.run(1);assert.ok(p.half);const mine=p.inPool*Math.sqrt(1.3),fees=p.fees;w.set(A,{native:1.3e-6,vol5:10000});await w.run(1);near(p.fees-fees,.002*10000/5*mine/(50000+mine),'one minute of trading');
  [w,p]=await start();const cost=p.cost,put=p.inPool;w.silent=new Set([A]);w.set(A,{native:1.3e-6});await w.run(1);near(p.cost-cost,put/2*Math.sqrt(1.3)/2*(.01+.03/2)+.02);
  const cash=w.state.pools.cash;delete w.rows[pairOf(A)];await w.run(25*60,5);const d=w.state.pools.done[0];assert.match(d.why,/gone/);near(w.state.pools.cash,cash,'what TP1 brought stays, the rest is lost');near(d.price,put/2*Math.sqrt(1.3)-put);
});
test('P34. two looks at once are one',async()=>{
  const w=world({rows:{[A]:{},[B]:{}}}),u=world({rows:{[A]:{},[B]:{}}});for(const x of [w,u]){await x.run(1);x.set(A,{native:1.3e-6});x.now+=60000;}
  await w.pools.tick();await Promise.all([u.pools.tick(),u.pools.tick(),u.pools.tick()]);assert.deepEqual(u.asked,w.asked);assert.equal(u.offers,w.offers);assert.deepEqual(u.state,w.state);
});
test('P29. a pool saved before this rule goes on, and the calm pool has no targets',async()=>{
  const w=world({rows:{[A]:{}}});await w.run(1);delete w.state.pools.sum.tp1;delete w.state.pools.sum.tp2;const again=world({state:JSON.parse(JSON.stringify(w.state)),rows:{[A]:{native:1.3e-6}}});again.now=w.now;again.rows[CALM]=calmRow({native:61*1.6});await again.run(1);
  assert.equal(poolsView(again.state,true).tp1,1);assert.equal(poolsView(again.state,true).tp2,0);const calm=again.state.pools.open.find(x=>x.calm);assert.equal(calm.half??null,null);
});
test('P30. visitors and the page show TP1 and TP2',()=>{
  const s={mode:'paper',curve:[],positions:[],learn:{journal:{rows:[]}}},v=watchView({...s,pools:{start:1,tp1:2,tp2:1,open:[{mint:A,half:true,x:'ZZ'}],done:[]}});
  assert.equal(v.pools.tp1,2);assert.equal(v.pools.tp2,1);assert.equal(v.pools.open[0].half,true);assert.doesNotMatch(JSON.stringify(v),/ZZ/);
  const p=readFileSync(new URL('../deskpage.mjs',import.meta.url),'utf8'),card=p.slice(p.indexOf('function drawPools('),p.indexOf('function drawFalls('));assert.match(card,/TP1/);assert.match(card,/TP2/);assert.match(card,/x\.half/);
});
