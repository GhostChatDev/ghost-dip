// The owner's choice of 2026-12-26: scan smaller coins too, a market cap of $8k to $500k, then up to $1M, then from $5k. Practice money only; real money keeps its own rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as S from '../strategy.mjs';
import {WIDE,SIZE_SAY} from '../bigrules.mjs';
import {moveUp,wideView} from '../wide.mjs';
import {createMarket,newcomers,dumped} from '../market.mjs';
import {createFeed} from '../feed.mjs';
import {ruleOf} from '../serviceRules.mjs';
import {safety} from '../safety.mjs';
import {testBooks} from '../testbooks.mjs';
import {b58encode} from '../pumplogs.mjs';

const A=b58encode(Buffer.alloc(32,1)),src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
function world(t,cap){
  const real=Date.now;let now=real();Date.now=()=>now;t.after(()=>{Date.now=real;});
  const price=cap/1e9,info={id:A,name:'Coin',decimals:6,mcap:cap,usdPrice:price,liquidity:7000,graduatedAt:'2026-12-25T00:00:00Z',stats5m:{liquidityChange:0,numTraders:40,numNetBuyers:12},audit:{mintAuthorityDisabled:true,freezeAuthorityDisabled:true,topHoldersPercentage:20}};
  const m=createMarket({ask:async()=>[info],dex:async l=>l.map(mint=>({mint,cap,price,native:price/100,at:Date.now(),fetchedAt:Date.now(),priceAt:Date.now(),priceAge:'known',dex:'pumpswap',pair:'P1',liq:5000,buys:60,sells:20,change:6,volume:9000})),offer:async()=>({buy:{price:price*1.01},sell:{price:price*.99}})});
  return {m,why:()=>safety(m.safetyOf(A)).why,sec:async n=>{for(let k=0;k<n;k++){now+=1000;await m.round();}}};
}

test('L1. coins from $5k to $1M can be bought; under $5k cannot',async t=>{
  assert.deepEqual([WIDE.capMin,WIDE.capMax],[5000,1000000]);
  for(const cap of [5100,8100,9500,4.9e5,9.9e5]){const w=world(t,cap);await w.sec(25);assert.equal(w.why(),null,String(cap));assert.ok(S.eligible(w.m.quote(A),WIDE),String(cap));}
  const w=world(t,4900);await w.sec(25);assert.ok(w.m.quote(A),'watched');assert.ok(!S.eligible(w.m.quote(A),WIDE),'not bought');
});
test('L2. a coin just under the range is watched, so its price is there when it gets in',async t=>{
  const w=world(t,4300);await w.sec(25);assert.ok(w.m.quote(A));
  const x=world(t,5000);await x.sec(25);assert.equal(x.m.quote(A),null,'far under: not watched');
});
test('L3. real money, the trade size and the copies are as they were',()=>{
  assert.deepEqual([S.RULES.capMin,S.RULES.capMax,S.RULES.stake],[8000,15000,5]);assert.deepEqual([WIDE.stake,WIDE.hold,WIDE.takeProfitPct,WIDE.stopLossPct],[61,2,8,8]);
  const state={paper:S.book(100),ai:{log:[]}};moveUp(state,5);testBooks(state,0);assert.equal(state.big.since,5);moveUp(state,9);assert.equal(state.big.since,5,'the count does not start again');
});
test('L4. every text says the new range',()=>{
  assert.equal(SIZE_SAY,'$5k to $1M');assert.match(ruleOf('scan'),/\$5k–1M/);
  const state={paper:S.book(100)};moveUp(state,1);assert.match(wideView(state).rules.now,/\$5k to \$1M/);
  for(const f of ['bigrules.mjs','market.mjs','team.mjs','autopilot.mjs','voters.mjs','serviceRules.mjs','wide.mjs','deskpage.mjs','RENDER.md','README.md'])assert.doesNotMatch(src(f),/\$11k to \$500k|\$11k–500k/,f);
});

// Jupiter's "popular" lists start far above $5k. The live link sees every new coin as it trades, so the scanner takes the busy ones from it.
function found(t,o={}){
  const real=Date.now;let now=real();Date.now=()=>now;t.after(()=>{Date.now=real;});
  const w={cap:9000,list:[A],asked:0,spread:.01,...o};
  const info=()=>({id:A,name:'Coin',decimals:6,mcap:w.cap,usdPrice:w.cap/1e9,liquidity:7000,stats5m:{numTraders:40,numNetBuyers:12},audit:{mintAuthorityDisabled:true,freezeAuthorityDisabled:true,topHoldersPercentage:20}});
  w.m=createMarket({found:()=>w.list,sold:()=>!!w.sold,held:()=>[],ask:async u=>u.includes('search?query=')?[info()]:[],
    dex:async l=>l.map(mint=>({mint,cap:w.cap,price:w.cap/1e9,native:w.cap/1e11,at:Date.now(),fetchedAt:Date.now(),priceAt:Date.now(),priceAge:'known',dex:'pumpfun',curve:true,pair:'P1',liq:0,buys:60,sells:20,change:6,volume:9000})),
    offer:async()=>{w.asked++;const k=w.asked===w.badAt?.05:w.spread;return {buy:{price:w.cap/1e9*(1+k)},sell:{price:w.cap/1e9*(1-k)}};}});
  w.why=()=>safety(w.m.safetyOf(A)).why;w.sec=async n=>{for(let k=0;k<n;k++){now+=1000;await w.m.round();}};return w;
}
test('L5. a busy new coin from the live link is scanned, though no popular list shows it',async t=>{
  const w=found(t);await w.sec(45);assert.ok(w.m.quote(A),'watched');assert.equal(w.why(),null);assert.ok(S.eligible(w.m.quote(A),WIDE));
});
test('L6. a coin found while it was still too small is read again, and gets in when it has grown',async t=>{
  const w=found(t,{cap:3000});await w.sec(45);assert.equal(w.m.quote(A),null);w.cap=9500;await w.sec(100);assert.ok(w.m.quote(A),'its old numbers were asked again');
});
test('L7. which coins the live link hands over: the right size, busy, creator not out, the busiest first, 30 at most',()=>{
  const c=(mint,o={})=>({mint,cap:9000,buys:20,sells:5,creatorSold:false,...o});
  assert.deepEqual(newcomers([c('a'),c('small',{cap:5000}),c('big',{cap:2e6}),c('mid',{cap:7e5}),c('none',{cap:null}),c('quiet',{buys:7,sells:0}),c('dumped',{sells:25}),c('sold',{creatorSold:true}),c('unknown',{creatorSold:null,buys:30})]),['unknown','a','mid']);
  assert.equal(newcomers(Array.from({length:50},(_,i)=>c('m'+i))).length,30);
  const r=src('runner.mjs');assert.match(r,/found:\(\)=>live\|\|botOn\|\|!feed\?\[\]:newcomers\(feed\.coins\(\)\)\.filter\(m=>!dumped\(feed,m\)\)/);assert.match(r,/sold:m=>dumped\(feed,m\)/);
});
test('L8. a small coin that costs over 7% to buy and sell back is asked again after a minute, not every few seconds',async t=>{
  const w=found(t,{spread:.04});await w.sec(45);const first=w.asked;assert.ok(first>=1,'it was priced');await w.sec(120);assert.ok(w.asked-first<=3,'asked '+(w.asked-first)+' times in 2 minutes');
  const ok=found(t);await ok.sec(45);const n=ok.asked;await ok.sec(120);assert.ok(ok.asked-n>=10,'a fair one stays watched closely: '+(ok.asked-n));
});

const addr=n=>b58encode(Buffer.alloc(32,n+10));
test('L9. a coin whose creator has sold is known as such, also when that sale is long gone from the trade list',()=>{
  const feed=createFeed(),M=addr(1),creator=addr(2);feed.setSolUsd(60);feed.addToken({mint:M,creator});
  let n=0;const trade=(side,wallet)=>assert.ok(feed.ingest({mint:M,sig:'s'+(n++),wallet,side,sol:.3,price:1e-7,tokens:3e6,time:Date.now(),reserve:1}));
  trade('buy',addr(3));assert.equal(dumped(feed,M),false);trade('sell',creator);for(let i=0;i<320;i++)trade('buy',addr(3+i%50));
  assert.equal(dumped(feed,M),true);assert.equal(dumped(null,M),false);assert.equal(dumped(feed,addr(9)),false);
});
test('L10. such a coin is not bought, also when the sale comes after the scanner took it on',async t=>{
  const w=found(t);await w.sec(45);assert.equal(w.why(),null);w.sold=true;assert.match(w.why(),/creator has sold/);
});
test('L11. one dear offer among fair ones does not rest the coin; only two in a row do',async t=>{
  const w=found(t,{badAt:3});await w.sec(45);const n=w.asked;assert.ok(n>=3,'the dear one was among them: '+n);await w.sec(40);assert.ok(w.asked-n>=4,'still watched closely: '+(w.asked-n));assert.equal(w.why(),null);
});
test('L12. the page no longer says the practice account ignores the new coins',()=>{
  const p=src('deskpage.mjs');assert.doesNotMatch(p,/find their coins in other lists now/);assert.match(p,/also takes busy coins from here/);
});
