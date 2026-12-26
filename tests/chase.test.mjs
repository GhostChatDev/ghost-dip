// The owner's choice (2026-12-26): a price that keeps rising is the signal, so it no longer blocks the practice buy. A falling price still does,
// real money keeps its checks, and a practice buy pays the newest price, never the older lower one.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as S from '../strategy.mjs';
import {WIDE} from '../bigrules.mjs';
import {scanPaper} from '../engine.mjs';
import {fairOffer} from '../market.mjs';
import {createBrain} from '../brain.mjs';
const A='A'.repeat(44),P=9e-5,src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const row=price=>({mint:A,name:'T',cap:price*1e9,price,native:price/100,at:Date.now(),priceAt:Date.now(),source:'feed',buys:30,sells:5,change:20,volume:4000});
// later = what each further look at the price list says, against the price the scan saw (its first look).
async function buy(rules,later){
  const b=S.book(610);let px=P,n=0,said;
  const look=()=>row(px*(n++===0?1:later[n-2]??later.at(-1))),feed={quotes:()=>[look()],quote:()=>row(px),coins:()=>[],safetyOf:()=>({creatorSold:false,buyers30:20,topShare:.1}),status:()=>({up:true,solUsd:61})};
  for(let i=0;i<3&&!b.pos;i++){n=0;said=await scanPaper({b,feed,feedUp:true,rules,paperSafety:true,quotes:async q=>({at:Date.now(),buy:{price:q.price},sell:{price:q.price*.99}})});px*=1.01;}
  return {b,said,seen:px/1.01};
}
test('C1. the practice account buys a coin that rose while it was buying, and pays the newest price',async()=>{
  const {b,seen}=await buy(WIDE,[1.15,1.3]);assert.ok(b.pos,'bought');
  assert.ok(Math.abs(b.pos.price/(seen*1.3)-1)<1e-9,'paid the price of the last look, '+b.pos.price/seen);
});
test('C2. a falling price still blocks it',async()=>{
  for(const later of [[.95],[1.1,1.0]]){const {b,said}=await buy(WIDE,later);assert.equal(b.pos,null,String(later));assert.equal(said,'Quote changed');}
});
test('C3. every other book keeps the 2% limit, real money too',async()=>{
  assert.ok(!('chase' in S.RULES)&&!('chase' in S.PAPER));
  const {b,said}=await buy({...WIDE,chase:false},[1.15]);assert.equal(b.pos,null);assert.equal(said,'Quote changed');
});
test('C4. an offer above the price seen is taken when chasing, one that costs over 3% is not',()=>{
  const q={price:1},o=(b,s)=>({buy:{price:b},sell:{price:s}});
  assert.equal(fairOffer(q,o(1.2,1.18)),null);assert.ok(fairOffer(q,o(1.2,1.18),.5));assert.equal(fairOffer(q,o(1.2,1.1),.5),null);assert.equal(fairOffer(q,o(.9,.89),.5),null);
  assert.match(src('runner.mjs'),/fairOffer\(q,await jupiterQuotes\([^\n]*,WIDE\.chase\?\.5:\.04,fairFor\(WIDE,q\.cap\)\)/);
});
test('C5. a yes from the AI still counts when the price went up since the vote, not when it fell',()=>{
  let px=P;const market={quote:()=>row(px),quotes:()=>[],status:()=>({up:true}),safetyOf:()=>({verdict:null}),traders:()=>25};
  const brain=createBrain({state:{paper:S.book(610)},market});brain.asked(A,P);brain.voted(A,[{who:'flow',yes:true},{who:'risk',yes:true}]);
  px=P*1.4;assert.equal(brain.news(A),null);px=P*.9;assert.equal(brain.news(A),'the price moved since the vote');
});
