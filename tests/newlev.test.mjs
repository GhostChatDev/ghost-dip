// The owner's choice of 27 December 2026: the new-coin fall bet with 2 times leverage, a tenth of the account as its own money in each bet.
// Test 59: at 2x to 3x with 10% it roughly doubled the gain with a deepest fall of about 20%; at 10x a quarter of the bets were liquidated. Practice only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NEWC,NEWC2,createNewCoins,newCoinsView} from '../newcoins.mjs';
import {PRACTICE_USD,SOL_USD} from '../bigrules.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,(m??'')+' '+a+' is not '+b);
const HOUR=3600000,DAY=24*HOUR,D0=NEWC.from,E=721,T0=D0-30*DAY+5*HOUR,dayOf=t=>Math.floor(t/DAY)*DAY;
const path=(...hours)=>h=>h<=3?110:h<E?100:hours[h-E]??hours.at(-1);
async function one(price,{rule=NEWC2,state={}}={}){
  const w={state,now:D0+DAY+10*HOUR},coins=new Map([['BTCUSDT',{t0:Date.UTC(2024,0,1),price:()=>100,vol:1e5}],['AAAUSDT',{t0:T0,price,vol:1e5}]]),there=d=>d+DAY+10*HOUR<=w.now;
  const day=async(n,d)=>{const c=coins.get(n);if(!there(d)||!c)return null;const out=[];for(let t=Math.max(d,c.t0);t<d+DAY;t+=HOUR){const p=c.price((t-c.t0)/HOUR);if(p===null)break;out.push([t,...(Array.isArray(p)?p:[p,p,p,p]),c.vol]);}return out.length?out:null;};
  const bot=createNewCoins({state,rule,names:async()=>[...coins.keys()].filter(n=>there(dayOf(coins.get(n).t0))),first:async n=>dayOf(coins.get(n).t0),day,now:()=>w.now,wait:async()=>{},pick:()=>0});
  for(let i=0;i<6*24*4;i++){w.now+=HOUR/4;await bot.tick();}return state.newcoins;
}
const cost=stake=>stake*(NEWC.fee+NEWC.funding)+NEWC.fixed;
test('V1. 2 times leverage with a tenth of the account in each bet; the rule itself is as it was tested',()=>{
  assert.deepEqual([NEWC2.lev,NEWC2.margin,NEWC2.start],[2,.1,PRACTICE_USD]);const {lev,margin,start,...rest}=NEWC2;assert.deepEqual(rest,{...NEWC});assert.equal(NEWC.lev,undefined);near(NEWC.stake,SOL_USD);
});
test('V2. the first bet is $122: $61 of its own money, twice; a win is twice as big',async()=>{
  const B=await one(path([100,101,79,90])),d=B.done[0];near(d.net,122/2*.25-cost(122));near(B.net,d.net);
  const open=await one(path([100,101,99,100],[100,101,99,100]),{}); // ends by time: look at the bet while it ran
  near((await one(path([100,150,79,90]),{rule:NEWC})).done[0].net,-61*.5-cost(61),'without leverage as before');assert.ok(open.done.length);
});
test('V3. at 49% up the exchange closes it: its own $61 is lost, never more',async()=>{
  let B=await one(path([100,150,96,140]));let d=B.done[0];near(d.net,-61);assert.match(d.why,/the exchange closed it/);near(d.pct,-50,'half of the bet, all of its own money');
  B=await one(path([100,148,96,140],[190,195,180,185]));near(B.done[0].net,-61,'it opened far above: still no more than its own money');
  B=await one(path([100,148,99,147]));assert.match(B.done[0].why,/^3 days were up/,'48% is not yet the end');
});
test('V4. the next bet follows the account, and the card says what it bets with',async()=>{
  const seed={since:D0,day:D0,first:{},open:[],side:[],done:[],pcts:[],n:1,wins:0,net:-61,tp1:0,tp2:0,other:{n:0,sum:0}},v=newCoinsView({newcoins:seed},true,NEWC2);near(v.stake,109.8);assert.equal(v.lev,2);assert.equal(newCoinsView({newcoins:seed},true).lev,1);
  const B=await one(path([100,101,79,90]),{state:{newcoins:seed}});near(B.done[0].net,109.8/2*.25-cost(109.8));
});
test('V5. a bet from before the change keeps its size and its 50% stop; the worker and the page use the new rule',async()=>{
  const old={coin:'AAAUSDT',entry:100,at:T0+E*HOUR,next:T0+E*HOUR,price:100,stake:61,half:false},seed={since:D0,day:D0,first:{},open:[old],side:[],done:[],pcts:[],n:0,wins:0,net:0,tp1:0,tp2:0,other:{n:0,sum:0}};
  const B=await one(path([100,150,96,140]),{state:{newcoins:seed}});const was=B.done.at(-1);near(was.net,-61*.5-cost(61));assert.match(was.why,/^the price rose 50%/);
  const r=src('runner.mjs');assert.match(r,/createNewCoins\(\{state,rule:NEWC2,/);assert.match(r,/newCoinsView\(state,running,NEWC2\)/);assert.match(src('deskpage.mjs'),/f\.lev>1/);
  for(const f of ['lock.mjs','wallet.mjs','usdcbot.mjs'])assert.doesNotMatch(src(f),/NEWC|newcoins/);
});
