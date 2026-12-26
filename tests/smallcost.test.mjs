// The owner's choice (2026-12-26): buy the small coins early. A coin of $60k or less may cost 7% to buy and sell back in the practice account;
// a bigger one still 3%. Pools and real money are as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WIDE} from '../bigrules.mjs';
import {fairOffer,fairFor,createMarket} from '../market.mjs';
import {moveUp,wideView} from '../wide.mjs';
import {book,RULES} from '../strategy.mjs';
const A='A'.repeat(44),src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
test('K1. the limit: 7% for a coin up to $60k, 3% above; other rules 3%',()=>{
  assert.deepEqual([fairFor(WIDE,8000),fairFor(WIDE,6e4),fairFor(WIDE,60001),fairFor(RULES,8000)],[.93,.93,.97,.97]);
  const q={price:1},o={buy:{price:1.03},sell:{price:.97}}; // about 6% there and back
  assert.equal(fairOffer(q,o),null);assert.ok(fairOffer(q,o,.5,.93));assert.equal(fairOffer(q,{buy:{price:1.05},sell:{price:.96}},.5,.93),null);
  assert.match(src('runner.mjs'),/WIDE\.chase\?\.5:\.04,fairFor\(WIDE,q\.cap\)\)/);assert.match(src('runner.mjs'),/return o\?fairOffer\(q,o\):false/,'the pools keep 3%');
});
async function asked(t,cap){
  const real=Date.now;let now=real();Date.now=()=>now;t.after(()=>{Date.now=real;});let n=0;const price=cap/1e9;
  const info={id:A,name:'c',decimals:6,mcap:cap,usdPrice:price,liquidity:7000,graduatedAt:'2026-12-25T00:00:00Z',stats5m:{liquidityChange:0,numTraders:40,numNetBuyers:12},audit:{mintAuthorityDisabled:true,freezeAuthorityDisabled:true,topHoldersPercentage:20}};
  const m=createMarket({ask:async()=>[info],dex:async l=>l.map(mint=>({mint,cap,price,native:price/100,at:now,fetchedAt:now,priceAt:now,priceAge:'known',dex:'pumpswap',pair:'P',liq:5000,buys:60,sells:20,change:6,volume:9000})),offer:async()=>{n++;return {buy:{price:price*1.03},sell:{price:price*.97}};}});
  const run=async s=>{for(let k=0;k<s;k++){now+=1000;await m.round();}};await run(45);const first=n;await run(120);return n-first;
}
test('K2. a small coin that costs 6% stays watched closely; a big one is asked again only after a minute',async t=>{
  assert.ok(await asked(t,9000)>=10);assert.ok(await asked(t,2e5)<=3);
});
test('K3. the card says both limits',()=>{
  const state={paper:book(100)};moveUp(state,1);assert.match(wideView(state).rules.cost,/over 7% .*up to \$60k.*over 3%/);
  assert.match(src('deskpage.mjs'),/wd\.rules\.cost/);
});
