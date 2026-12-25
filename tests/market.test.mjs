// The bigger coins ($11k to $500k) for the two test accounts: where they come from, what stops a buy, and the wallets the owner follows. Paper only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as S from '../strategy.mjs';
import {createMarket,bigRows,fairOffer} from '../market.mjs';
import {createTeam} from '../team.mjs';
import {planQuestion} from '../autopilot.mjs';
import {aiDay} from '../roles.mjs';
import {jupiter} from '../setup.mjs';
import {createFollow,boughtIn} from '../follow.mjs';
import {WIDE,createWide} from '../wide.mjs';
import {createBrain} from '../brain.mjs';
import {scanBoth,sellPass,exitFromTrade} from '../engine.mjs';
import {safety} from '../safety.mjs';
import {heldMints} from '../held.mjs';
import {b58encode} from '../pumplogs.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),id=n=>b58encode(Buffer.alloc(32,n)),[A,B,C,W]=[1,2,3,9].map(id);
const info=(m,o={})=>({id:m,name:'Coin '+m.slice(0,3),decimals:6,mcap:1e5,usdPrice:1e-4,holderCount:900,updatedAt:new Date(Date.now()).toISOString(),...o,
  stats5m:{liquidityChange:3,numTraders:40,numNetBuyers:12,...o.stats5m},audit:{mintAuthorityDisabled:true,freezeAuthorityDisabled:true,topHoldersPercentage:20,...o.audit}});
const pair=(m,o={})=>({mint:m,cap:1e5,price:1e-4,native:1e-6,at:Date.now(),fetchedAt:Date.now(),priceAt:Date.now(),priceAge:'known',dex:'pumpswap',pair:'P1',liq:4e4,buys:60,sells:20,change:6,volume:9000,...o});
function world(t,{offer=null,infos={[A]:{}},pairs={},room=()=>true,held=[],followed=()=>0}={}){
  const real=Date.now;let now=real();Date.now=()=>now;t.after(()=>{Date.now=real;});const w={asks:[],dex:[],infos,pairs,held,down:false};
  w.offers=0;w.m=createMarket({offer:async q=>{w.offers++;const p=offer?offer(q.mint):w.pairs[q.mint]?.price??1e-4;return p?{buy:{price:p*1.01},sell:{price:p*.99}}:null;},room,held:()=>w.held,followed,ask:async u=>{w.asks.push(u);if(w.down)throw Error('x');const all=Object.entries(w.infos).map(([m,o])=>info(m,o)),q=u.split('query=')[1];return q?all.filter(x=>q.split(',').includes(x.id)):all;},
    dex:async l=>{w.dex.push(l);if(w.down)throw Error('x');return l.filter(m=>w.infos[m]||w.held.includes(m)).map(m=>pair(m,w.pairs[m]));}});
  w.sec=async(n=1)=>{for(let i=0;i<n;i++){now+=1000;await w.m.round();}};w.why=m=>safety(w.m.safetyOf(m)).why;return w;
}
test('K1. it finds coins, asks for few answers, and has a price of the last seconds',async t=>{
  const w=world(t);await w.sec(120);assert.equal(w.m.quotes().length,1);assert.equal(w.m.status().up,true);assert.ok(Date.now()-w.m.quote(A).priceAt<=5000);
  assert.ok(w.asks.length<=12,'Jupiter: '+w.asks.length+' questions in 2 minutes');assert.ok(w.dex.length<=31);assert.equal(w.why(A),null);assert.ok(S.eligible(w.m.quote(A),WIDE));
});
test('K2. what stops a buy: coins can be printed or frozen, few holders own it, not enough buyers, old numbers',async t=>{
  const no=async(i,p,rx)=>{const w=world(t,{infos:{[A]:i},pairs:{[A]:p}});await w.sec(25);assert.match(String(w.why(A)),rx);};
  await no({audit:{mintAuthorityDisabled:false}},{},/print/);await no({audit:{freezeAuthorityDisabled:null}},{},/frozen/);await no({audit:{topHoldersPercentage:70}},{},/few wallets/);await no({audit:{topHoldersPercentage:null}},{},/few wallets/);
  await no({stats5m:{numNetBuyers:2}},{},/more buyers than sellers/);await no({stats5m:{numNetBuyers:null}},{},/more buyers than sellers/);
  const w=world(t);await w.sec(25);w.down=true;await w.sec(70);assert.ok(w.why(A));assert.equal(w.m.status().up,false);assert.equal(w.m.quote(A),null);assert.equal(w.why(C),'not known');
});
test('K3. a coin that a followed wallet bought needs no crowd, but every safety check stays',async t=>{
  const quiet={stats5m:{liquidityChange:0,numNetBuyers:0}},w=world(t,{infos:{[A]:quiet},followed:()=>1});await w.sec(25);assert.equal(w.why(A),null);
  const x=world(t,{infos:{[A]:{...quiet,audit:{freezeAuthorityDisabled:false}}},followed:()=>1});await x.sec(25);assert.match(x.why(A),/frozen/);
});
test('K4. a coin with other decimals or the wrong size is left out; a held coin always keeps its price',async t=>{
  const w=world(t,{infos:{[A]:{decimals:9},[B]:{mcap:5e6}},held:[C]});await w.sec(30);assert.equal(w.m.quote(A),null);assert.equal(w.m.quote(B),null);assert.ok(w.m.quote(C));assert.ok(w.why(C),'known only as held: no buy');
});
test('K5. when Jupiter is busy it asks nothing; prices of held coins go on',async t=>{const w=world(t,{room:()=>false,held:[C]});await w.sec(30);assert.equal(w.asks.length,0);assert.ok(w.m.quote(C));});
test('K6. an offer far from the price seen, or one that costs over 5% there and back, is no offer',()=>{
  const q={price:1},o=(b,s)=>({buy:{price:b},sell:{price:s}});assert.ok(fairOffer(q,o(1.01,.985)));for(const x of [o(1.05,1.04),o(.95,.94),o(1.02,.96),null,{buy:{price:1}}])assert.equal(fairOffer(q,x),null);
});
test('K7. both test accounts trade these coins and never the small ones; the first account stays with the small ones',async t=>{
  const w=world(t);await w.sec(25);const state={paper:S.book(100),ai:{spent:0,total:0,log:[],limit:10}},quotes=async q=>({buy:{price:q.price*1.01},sell:{price:q.price*.99}}),wide=createWide({state,market:w.m,quotes}),brain=createBrain({state,market:w.m,quotes});
  const small={quotes:()=>[{...pair(B,{cap:9000,price:9e-6*(1+k/100),source:'feed',priceAt:Date.now()})}],quote:()=>small.quotes()[0],coins:()=>[],births:()=>new Map(),trades:()=>[],safetyOf:()=>({creatorSold:false,buyers30:20,topShare:.1}),status:()=>({up:true,solUsd:100})};let k=0;
  const go=async()=>{k++;w.pairs[A]={price:1e-4*(1+k/200),cap:1e5*(1+k/200)};await w.sec(5);await scanBoth({b:state.paper,rules:S.PAPER,feed:small,dex:[],feedUp:true,paperSafety:true,confirm:async()=>true,wide:[wide,brain]});await wide.job;await brain.job;};
  await go();await go();await go();assert.deepEqual(heldMints(wide.book),[A]);assert.deepEqual(heldMints(state.paper),[B]);assert.deepEqual(heldMints(brain.book),[],'nobody said LIKE');assert.equal(brain.next(),A);
  const p=wide.book.pos.price;w.pairs[A]={price:p*.915};await w.sec(5);await sellPass({b:state.paper,tests:[wide,brain],feed:small,feedUp:false,rules:S.PAPER,paperSafety:true});assert.equal(wide.book.log.at(-1).reason,'stop');
});
test('K8. it sells at +15%, -8%, after 2 hours, and when the pool is emptied',async t=>{
  assert.deepEqual([WIDE.capMin,WIDE.capMax,WIDE.takeProfitPct,WIDE.stopLossPct,WIDE.timeMs,WIDE.dayLossUsd],[11000,500000,15,8,7200000,10]);
  for(const [k,over,later,why] of [[1.151,{},0,'profit'],[.919,{},0,'stop'],[1.1,{},0,null],[.93,{},0,null],[1,{},7200,'time'],[1,{},3600,null],[1,{liq:400},0,'liquidity is gone'],[4.2,{cap:4.2e5},0,'profit']]){
    const w=world(t);await w.sec(25);const b=S.book(100);b.pos={mint:A,price:1e-4,qty:5e4,cost:5,time:Date.now()-later*1000};w.held=[A];w.pairs[A]={price:1e-4*k,...over};await w.sec(22);assert.equal(await exitFromTrade(b,w.m,A,()=>true,WIDE,true),why,String([k,why]));}
});
test('K9. the count starts again once, the old trades stay saved, and a restart does not start it again',()=>{
  const old={since:5,book:{...S.book(90),log:[{side:'buy',mint:A}]}},state={paper:S.book(100),wide:old,brain:{since:6,book:S.book(100),picks:[],usd:.07,day:'d',today:.07},ai:{log:[]}};
  createWide({state,market:null});createBrain({state,market:null});assert.equal(state.wide.book.log.length,0);assert.equal(state.past.length,2);assert.equal(state.past[0].book.log.length,1);assert.ok(state.past[0].until);assert.equal(state.brain.today,.07,'the money of today stays counted');
  const w=state.wide,b=state.brain;createWide({state,market:null});createBrain({state,market:null});assert.equal(state.wide,w);assert.equal(state.brain,b);assert.equal(state.past.length,2);
});
const SOLM='So11111111111111111111111111111111111111112';
const tx=({mint=A,before=0,after=100,lam=[2e9,1e9],usdc=null,signer=W}={})=>({blockTime:Math.floor(Date.now()/1000),transaction:{message:{accountKeys:[{pubkey:signer},{pubkey:W}]}},meta:{err:null,fee:5000,preBalances:signer===W?lam.slice(0,1):[1e9,lam[0]],postBalances:signer===W?lam.slice(1):[1e9,lam[1]],
  preTokenBalances:[{mint,owner:W,uiTokenAmount:{uiAmount:before}},...(usdc?[{mint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',owner:W,uiTokenAmount:{uiAmount:usdc[0]}}]:[])],postTokenBalances:[{mint,owner:W,uiTokenAmount:{uiAmount:after}},...(usdc?[{mint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',owner:W,uiTokenAmount:{uiAmount:usdc[1]}}]:[])]}});
test('F1. a buy of a followed wallet: it paid and got coins. A gift, a sale and SOL itself are none, also when somebody else paid the fee',()=>{
  assert.deepEqual(boughtIn(tx(),W),[A]);assert.deepEqual(boughtIn(tx({lam:[1e9,1e9-5000]}),W),[],'a gift');assert.deepEqual(boughtIn(tx({before:100,after:0}),W),[]);assert.deepEqual(boughtIn(tx({mint:SOLM}),W),[]);
  assert.deepEqual(boughtIn(tx({lam:[1e9,1e9],usdc:[50,20],signer:B}),W),[A]);assert.deepEqual(boughtIn({meta:{err:{}}},W),[]);assert.deepEqual(boughtIn(null,W),[]);
});
test('F2. it asks the chain slowly, remembers a buy for 10 minutes, and rests after a no',async t=>{
  const real=Date.now;let now=real();Date.now=()=>now;t.after(()=>{Date.now=real;});let calls=0,no=false,list=[{address:W}];
  const f=createFollow({list:()=>list,rpc:async(m)=>{calls++;if(no)throw Error('429');return m==='getSignaturesForAddress'?[{signature:'s1',blockTime:Math.floor(now/1000)-5,err:null},{signature:'old',blockTime:1,err:null}]:tx();}});
  const sec=async n=>{for(let i=0;i<n;i++){now+=1000;await f.round();}};await sec(10);assert.equal(f.count(A),1);assert.deepEqual(f.coins(),[A]);assert.ok(calls<=5);no=true;const c=calls;await sec(30);assert.ok(calls-c<=1);
  now+=600000;assert.equal(f.count(A),0);list=[];const d=calls;await sec(60);assert.equal(calls,d,'nobody to follow: no question');
});
test('K10. the worker: practice only, both accounts on the bigger coins, sales on every new price, no real-money file knows it',()=>{
  const r=src('runner.mjs');assert.match(r,/createMarket\(/);assert.match(r,/createWide\(\{state,market/);assert.match(r,/createBrain\(\{state,market/);assert.match(r,/running&&!live&&!botOn\)void market\.round\(\)/);
  for(const f of ['usdcbot.mjs','wallet.mjs','usdcdesk.mjs','strategy.mjs'])assert.doesNotMatch(src(f),/market\.mjs|follow\.mjs/);
});
test('K11. the status line does not claim an AI check that the first account does not have',()=>{assert.match(src('deskpage.mjs'),/s\.team\?'the rules buy and sell · the AI decides only in the AI account'/);});
const dexRow=(m,o={})=>({chainId:'solana',dexId:'pumpswap',pairAddress:'P1',baseToken:{address:m,name:'x'},quoteToken:{address:SOLM},marketCap:1e5,priceUsd:'0.0001',priceNative:'0.000001',liquidity:{usd:4e4},txns:{m5:{buys:9,sells:3}},priceChange:{m5:1},volume:{m5:900},...o});
test('K12. price rows: the biggest real pool; no old curve beside a pool, no row without a known pool, no pair in another money',async()=>{
  const get=async l=>(await bigRows([A],async()=>({ok:true,json:async()=>l}))).map(q=>[q.liq,q.price]);
  assert.deepEqual(await get([dexRow(A,{dexId:'pumpfun',liquidity:undefined,priceUsd:'0.00005'}),dexRow(A)]),[[4e4,1e-4]]);assert.deepEqual(await get([dexRow(A,{dexId:'pumpfun',liquidity:undefined})]),[[0,1e-4]],'no pool yet: createMarket drops it when it left the curve');assert.deepEqual(await get([dexRow(A,{liquidity:undefined})]),[]);
  assert.deepEqual(await get([dexRow(A,{quoteToken:{address:B}})]),[]);assert.deepEqual(await get([dexRow(A,{liquidity:{usd:1}})]),[[1,1e-4]]);assert.deepEqual(await get([dexRow(A),dexRow(A,{liquidity:{usd:9e4},priceUsd:'0.00011'})]),[[9e4,1.1e-4]]);
});
test('K13. one strange row sells nothing: another pool with another price waits a minute, an empty pool must be seen twice',async t=>{
  const w=world(t,{held:[A],offer:()=>null});await w.sec(12);const p=w.m.quote(A).price;w.pairs[A]={pair:'other',price:p*.45};await w.sec(10);assert.equal(w.m.quote(A)?.price??p,p);w.pairs[A]={};await w.sec(10);assert.equal(w.m.quote(A).price,p);
  const same=Date.now()+5000;w.pairs[A]={liq:100,price:p*10,priceAt:same};await w.sec(10);assert.equal(w.m.quote(A)?.price??p,p,'seen once: no sale at that price');assert.ok(!w.m.safetyOf(A).exit);
  await w.sec(10);assert.ok(!w.m.safetyOf(A).exit,'the same stored answer twice is one look');w.pairs[A].priceAt=same+9000;await w.sec(10);assert.equal(w.m.safetyOf(A).exit,'liquidity is gone');assert.ok(w.m.quote(A).price<=p*.9,'an empty pool pays less than the last good price, never more');
  w.pairs[A]={liq:0,price:p};await w.sec(10);assert.ok(w.m.quote(A).price<p*.01);assert.ok(S.valid(w.m.quote(A)));
});
test('K14. held coins and coins a followed wallet bought are always looked up, quiet coins are forgotten',async t=>{
  const many=Object.fromEntries(Array.from({length:130},(_,i)=>[id(i+20),{}])),w=world(t,{infos:many,held:[A]});const listed=u=>!u.includes('query=');let want=[];
  const m=createMarket({offer:async q=>({buy:{price:q.price},sell:{price:q.price}}),held:()=>[A],wanted:()=>want,followed:x=>want.includes(x)?1:0,ask:async u=>{w.asks.push(u);return listed(u)?Object.keys(many).map(x=>info(x)):u.split('query=')[1].split(',').map(x=>info(x));},dex:async l=>l.map(x=>pair(x))});
  const real=Date.now,go=async n=>{for(let i=0;i<n;i++){const t0=Date.now();Date.now=()=>t0+1000;await m.round();}};await go(60);want=[B];await go(60);assert.equal(m.safetyOf(B).verdict,null,'found by the wallet, not by a list');
  const last=w.asks.findLast(u=>!listed(u)).split('query=')[1].split(',');assert.ok(last.includes(A)&&last.includes(B)&&last.length<=100);
  for(const k of Object.keys(many))delete many[k];await go(700);assert.ok(w.asks.findLast(u=>!listed(u)).split('query=')[1].split(',').length<=2,'nobody lists them any more');Date.now=real;
});
test('K15. the desk counts a coin as ready only when it could really be bought',async t=>{
  for(const [i,p,ready,rx] of [[{},{},1,/^$/],[{stats5m:{numTraders:2}},{},0,/different traders/],[{},{sells:60},0,/buys/]]){const w=world(t,{infos:{[A]:i},pairs:{[A]:p}});await w.sec(40);const v=w.m.view(WIDE,20);assert.equal(v.ready,ready);assert.match(v.no.map(x=>x[0]).join(),rx);}
});
test('F3. a read that failed is tried again; the newest buy is read first and the wallets keep their turn',async t=>{
  const real=Date.now;let now=real();Date.now=()=>now;t.after(()=>{Date.now=real;});let fail=2;const f=createFollow({list:()=>[{address:W}],rpc:async m=>m==='getSignaturesForAddress'?[{signature:'s1',blockTime:Math.floor(now/1000)-5,err:null}]:fail-->1?(()=>{throw Error('429');})():fail===0?null:tx()});
  for(let i=0;i<90;i++){now+=1000;await f.round();}assert.equal(f.count(A),1);
  const order=[],T=now,g=createFollow({list:()=>[{address:W},{address:B}],rpc:async(m,p)=>{order.push(m==='getTransaction'?p[0]:'poll');return m==='getTransaction'?tx():p[0]===W?[3,2,1].map(n=>({signature:'n'+n,blockTime:Math.floor(T/1000)-60+n,err:null})):[];}});
  for(let i=0;i<30;i++){now+=1000;await g.round();}assert.equal(order.find(x=>x!=='poll'),'n3');assert.ok(order.slice(0,4).filter(x=>x==='poll').length>=2);
});
test('T1. the models get the numbers and the words of the bigger coins, once a minute, and never for the first account',async t=>{
  const real=Date.now;let now=real();Date.now=()=>now;t.after(()=>{Date.now=real;});const sent=[],pos=[{mint:A,time:now,price:1,tp:15,sl:8,who:'ai'},{mint:B,time:now,price:1,tp:20,sl:8}],asked=[];
  const old={mint:C,at:now-5e5,who:'wide',start:{capUsd:9000}},st={rows:[old]},ai={spent:0,total:0,log:[],limit:9,day:aiDay()};
  const team=createTeam({st,ai,key:()=>'k',held:()=>pos,sold:()=>null,now:()=>now,facts:(m,who)=>{asked.push([m,who]);return who?{price:1,start:{capUsd:1e5,liquidityUsd:4e4},now:{liquidityUsd:4e4}}:{price:1,start:{capUsd:9000},now:{}};},
    api:async(u,q)=>{const b=JSON.parse(q.body);sent.push(b);return {ok:true,json:async()=>({usage:{cost:.0001,prompt_tokens:1,completion_tokens:1},choices:[{message:{content:'{"act":"HOLD","verdict":"LIKE"}'}}]})};}});
  assert.ok(old.done,'the account of this trade started again');for(let i=0;i<120;i++){now+=1000;team.turn();for(let k=0;k<8;k++)await new Promise(r=>setImmediate(r));}
  const watch=sent.filter(b=>b.model.includes('deepseek')),big=watch.filter(b=>/at once/.test(b.messages[0].content)),small=watch.filter(b=>!big.includes(b));
  assert.ok(big.length>=1&&big.length<=2,'once a minute: '+big.length);assert.ok(small.length>=6);
  for(const b of big){assert.match(b.messages[0].content,/\$11k to \$500k/);assert.doesNotMatch(b.messages[0].content,/minutes old|30 seconds|3 percent/);assert.match(b.messages[1].content,/"liquidityUsd":40000/);}
  for(const b of small)assert.doesNotMatch(b.messages[0].content,/\$11k/);assert.ok(asked.some(x=>x[0]===A&&x[1]==='ai'));assert.ok(!asked.some(x=>x[0]===B&&x[1]));
});
test('T2. the plan sees small and bigger coins apart',()=>{
  const r=(cap,pct,big)=>({mint:A,at:1,start:{capUsd:cap,...(big?{liquidityUsd:4e4}:{})},done:{at:2,pct,move:1,why:'x'}}),q=planQuestion({rows:[r(9000,5),r(2e5,7,true)]});
  assert.equal(q.winners.capUsd,9000);assert.equal(q.finished,1);assert.equal(q.bigger.winners.capUsd,200000);assert.equal(q.bigger.averagePct,7);
});
test('K16. the wiring: offers are checked, the first account goes first at Jupiter, wallets count, every price can sell',()=>{
  const r=src('runner.mjs');for(const x of [/fairOffer\(q,await jupiterQuotes\(/,/room:\(\)=>Date\.now\(\)-jup\.offerAt\(\)>=5000/,/followed:follow\.count,wanted:follow\.coins/,/onPrice:async mint=>\{[^\n]*exitFromTrade\(w\.book,market,mint/,/facts:mint=>market\.about\(mint\)/])assert.match(r,x);
  assert.match(src('zone.mjs'),/practice accounts still count/);assert.match(src('deskpage.mjs'),/practice accounts still count/);
});
test('K17. only Jupiter is silent: prices go on, but old numbers buy nothing; every new price of a held coin is looked at for a sale',async t=>{
  const real=Date.now;let now=real(),silent=false;Date.now=()=>now;t.after(()=>{Date.now=real;});const looked=[],m=createMarket({offer:async q=>({buy:{price:q.price},sell:{price:q.price}}),held:()=>[C],onPrice:async x=>{looked.push(x);},ask:async()=>{if(silent)throw Error('x');return [info(A)];},dex:async l=>l.map(x=>pair(x))});
  const sec=async n=>{for(let i=0;i<n;i++){now+=1000;await m.round();}};await sec(30);assert.equal(m.safetyOf(A).verdict,null);const n=looked.length;assert.ok(n>=6&&looked.every(x=>x===C));silent=true;await sec(70);assert.ok(m.quote(A));assert.equal(m.safetyOf(A).verdict,'its numbers are too old');assert.equal(m.traders(A),null);assert.ok(looked.length>n);
});
test('K18. DEX Screener keeps an answer for up to 30 seconds: its true age is told, and only a live offer makes a price new',async t=>{
  let price=1.1e-4;const w=world(t,{pairs:{[A]:{priceAt:Date.now()-25000}},offer:()=>price});await w.sec(16);
  const q=w.m.quote(A);assert.ok(Math.abs(q.price-1.1e-4)<1e-9);assert.ok(Math.abs(q.cap-1.1e5)<1);assert.ok(Date.now()-q.priceAt<=5000);assert.equal(w.why(A),null);
  price=null;await w.sec(20);assert.equal(w.m.quote(A),null,'the stored price is older than the last live one');assert.match(w.why(A),/live price/);
  const x=world(t,{infos:{[A]:{},[B]:{stats5m:{numNetBuyers:0}}}});await x.sec(60);assert.ok(x.offers<=13,'only coins it holds or could buy: '+x.offers);
  const rows=await bigRows([A],async()=>({ok:true,headers:new Headers({age:'25'}),json:async()=>[dexRow(A)]}));assert.ok(Date.now()-rows[0].priceAt>=25000&&Date.now()-rows[0].at<1000);
});
test('K19. an offer that cannot be sold again, or is far from the pool price, is not a price; a stop acts on the offer, not on the old row',async t=>{
  let o={buy:{price:1e-4},sell:{price:4e-5}};const w=world(t,{held:[A]});const m=createMarket({held:()=>[A],ask:async()=>[info(A)],dex:async l=>l.map(x=>pair(x,{priceAt:Date.now()-29000})),offer:async()=>o});const n=Date.now;let k=0;
  const go=async s=>{for(let i=0;i<s;i++){const t0=Date.now();Date.now=()=>t0+1000;await m.round();}};await go(12);assert.ok(Date.now()-m.quote(A).priceAt>20000);o={buy:{price:1},sell:{price:.99}};await go(6);assert.equal(m.quote(A).price,1e-4);
  o={buy:{price:9.2e-5},sell:{price:9.1e-5}};await go(6);const b=S.book(100);b.pos={mint:A,price:1e-4,qty:5e4,cost:5,time:Date.now()};assert.equal(await exitFromTrade(b,m,A,()=>true,WIDE,true),'stop');Date.now=n;
});
test('K20. these offers have their own limit at Jupiter: they do not slow down the questions of the first account',async()=>{
  const j=jupiter({raw:'',api:async()=>({ok:true,status:200})});for(let i=0;i<9;i++)await j.fetch('https://api.jup.ag/swap/v1/quote?x='+i,{},'offer');assert.equal(j.recent(true),0);assert.equal(j.offerAt(),0);await j.fetch('https://api.jup.ag/tokens/v2/x',{},true);assert.equal(j.recent(true),1);
});
test('K21. without offers the pool price can still sell a held coin; with an empty pool no offer hides it',async()=>{
  const real=Date.now;let now=real(),offers=false,liq=4e4;Date.now=()=>now;try{
    const looked=[],m=createMarket({held:()=>[A],onPrice:async x=>{looked.push(x);},ask:async()=>[info(A)],dex:async l=>l.map(x=>pair(x,{liq})),offer:async q=>offers?{buy:{price:1e-4},sell:{price:1e-4}}:null});
    const sec=async n=>{for(let i=0;i<n;i++){now+=1000;await m.round();}};await sec(30);assert.ok(looked.length>=2);offers=true;await sec(6);liq=50;await sec(25);assert.equal(m.safetyOf(A).exit,'liquidity is gone');assert.equal(m.quote(A).price,1e-4,'sold at what Jupiter really offers');
  }finally{Date.now=real;}
});
// One held coin A, a clock, and rows and offers that the test sets.
async function lab(run){
  const real=Date.now;let now=real();Date.now=()=>now;const w={held:[A],row:()=>({}),offer:async()=>null,info:[info(A)],asked:0};
  w.m=createMarket({held:()=>w.held,ask:async()=>w.info,dex:async l=>l.flatMap(x=>{const r=w.row(x);return r?[pair(x,r)]:[];}),offer:q=>{w.asked++;return w.offer(q.mint);}});
  w.sec=async(n=1)=>{for(let i=0;i<n;i++){now+=1000;void w.m.round();for(let k=0;k<12;k++)await new Promise(r=>setImmediate(r));}};w.now=()=>now;
  try{await run(w);}finally{Date.now=real;}
}
const at=p=>async()=>({buy:{price:p},sell:{price:p}});
test('K22. an old pool price never takes the place of a newer live price',()=>lab(async w=>{
  const stored=w.now()-20000;w.row=()=>({price:9.1e-5,priceAt:stored});w.offer=at(1.02e-4);await w.sec(12);assert.equal(w.m.quote(A).price,1.02e-4);w.offer=async()=>null;
  for(let i=0;i<30;i++){await w.sec();assert.ok([undefined,1.02e-4].includes(w.m.quote(A)?.price),'second '+i);}
  w.row=()=>({price:9.1e-5,priceAt:w.now()-1000});await w.sec(11);assert.equal(w.m.quote(A).price,9.1e-5,'a newer one does');
}));
test('K23. one slow offer does not hold up the other coins, and does not hang for ever',()=>lab(async w=>{
  w.held=[A,B];w.info=[info(A),info(B)];w.row=()=>({priceAt:w.now()-29000});let b=0;w.offer=m=>m===A?at(1e-4)():(b++,new Promise(()=>{}));await w.sec(15);
  for(let i=0;i<20;i++){await w.sec();assert.ok(w.now()-w.m.quote(A).priceAt<=9000,'second '+i);}assert.ok(b>=2,'asked again');
}));
test('K24. a held coin that DEX Screener does not know keeps its live price, also right after a restart, but is never bought',()=>lab(async w=>{
  w.offer=at(1e-4);await w.sec(12);w.row=()=>null;await w.sec(90);assert.equal(w.m.quote(A)?.price,1e-4);assert.ok(w.m.safetyOf(A).verdict);assert.ok(S.valid(w.m.quote(A)));
  await lab(async x=>{x.row=()=>null;x.offer=at(1.03e-4);await x.sec(60);assert.equal(x.m.quote(A)?.price,1.03e-4);assert.ok(x.m.safetyOf(A).verdict);});
}));
test('K25. after a gap a coin needs two live prices again',()=>lab(async w=>{
  w.held=[];w.offer=at(1e-4);await w.sec(40);assert.equal(w.m.safetyOf(A).verdict,null);w.row=()=>({sells:60});await w.sec(40);w.row=()=>({});
  const said=[];for(let i=0;i<12;i++){const n=w.asked;await w.sec();if(w.asked>n)said.push(w.m.safetyOf(A).verdict);}assert.match(said[0],/live price/);assert.equal(said[1],null);
}));
test('K26. without a SOL price there is no offer, and nothing breaks',()=>lab(async w=>{w.offer=()=>null;w.row=()=>({priceAt:w.now()});await w.sec(20);assert.ok(w.m.quote(A));await w.m.round();}));
test('K27. at most half of the offers Jupiter gives (20 in 10 seconds, 2 for each look), held coins first, none forgotten',()=>lab(async w=>{
  const many=Array.from({length:30},(_,i)=>id(i+40)),times=[];w.info=many.map(x=>info(x));w.held=many.slice(0,6);w.offer=async m=>{times.push([w.now(),m]);return {buy:{price:1e-4},sell:{price:1e-4}};};await w.sec(60);
  for(const [t0] of times)assert.ok(times.filter(x=>x[0]>=t0&&x[0]<t0+10000).length<=5);for(const m of w.held)assert.ok(times.filter(x=>x[1]===m).length>=3,'held coin');
  w.held=[many[0]];times.length=0;await w.sec(40);assert.ok(times.filter(x=>x[1]===many[0]).length>=6);assert.ok(many.slice(6).some(m=>w.m.safetyOf(m).verdict===null),'and room to buy');
}));
test('K28. an offer that comes after more than 4 seconds is not told as a new price',()=>lab(async w=>{
  let done;w.offer=()=>new Promise(r=>{done??=r;});w.row=()=>({price:1.2e-4,priceAt:w.now()-20000});await w.sec(13);assert.ok(done);await w.sec(6);done({buy:{price:1e-4},sell:{price:1e-4}});await w.sec(1);assert.equal(w.m.quote(A).price,1.2e-4);
}));
test('K29. it looks in five lists: the busy coins of the last 5 minutes and of the last hour',async t=>{
  const w=world(t);await w.sec(200);const l=new Set(w.asks.filter(u=>!u.includes('query=')).map(u=>u.split('/v2/')[1].split('?')[0]));assert.deepEqual([...l].sort(),['toporganicscore/5m','toptraded/1h','toptraded/5m','toptrending/1h','toptrending/5m']);
});
