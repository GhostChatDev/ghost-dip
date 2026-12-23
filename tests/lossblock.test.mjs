// After a losing sale the paper books do not buy that coin again for 60 minutes. Paper only: the real-money paths are unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import {book,step} from '../strategy.mjs';
import {installClock,scanBoth,replayRun} from '../engine.mjs';
import {report} from '../desk.mjs';

const A='AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',B='BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
const HOUR=3600000,T0=Date.UTC(2026,11,20,12);
const coin=(mint,price)=>({mint,cap:10000,price,native:price/100,at:Date.now(),priceAt:Date.now(),buys:30,sells:5,change:20,volume:5000});
const fill=(time,side,mint,price,qty=1000)=>({time,mode:'paper',side,mint,qty,price,fee:0.1,reason:'test'});
// A was bought for $5 and sold at `exit`, then B was traded, so the old "not the last coin sold" rule no longer covers A.
const after=(soldAt,exit)=>{const b=book(55);
  b.log=[fill(soldAt-60000,'buy',A,0.005),fill(soldAt,'sell',A,exit),fill(soldAt+1000,'buy',B,0.005),fill(soldAt+2000,'sell',B,0.006)];b.last=B;return b;};
// Two scans with a rising price: a buy if nothing stands in the way.
async function tryBuy(b,now,{order=null,opts={},asked=[]}={}){
  const clock=installClock(now-5000);
  try{
    const go=()=>{const q=coin(A,clock.p);return step(b,[q],async x=>{asked.push(x.mint);return true;},async()=>q,()=>true,order,true,opts);};
    clock.p=0.005;await go();clock.set(now);clock.p=0.00505;return await go();
  }finally{clock.restore();}
}

test('L1. a coin sold at a loss is not bought again for 60 minutes, also after another coin was traded',async()=>{
  for(const ms of [10000,30*60000,HOUR-1]){
    const b=after(T0,0.0045),asked=[];
    assert.match(await tryBuy(b,T0+ms,{asked}),/sold at a loss less than 60 minutes ago/,ms+' ms');
    assert.equal(b.pos,null);assert.deepEqual(asked,[],'no AI call is paid for a blocked coin');
  }
  const b=after(T0,0.0045);
  assert.equal(await tryBuy(b,T0+HOUR),'Buy: rising momentum','free again at exactly 60 minutes');
});
test('L2. a loss is counted after fees: a sale a little above the buy price still blocks, a winning sale does not',async()=>{
  assert.match(await tryBuy(after(T0,0.0051),T0+10000),/sold at a loss/,'+$0.10 before fees, -$0.10 after');
  assert.equal(await tryBuy(after(T0,0.006),T0+10000),'Buy: rising momentum');
});
test('L3. the block survives a restart, an older saved state and midnight',async()=>{
  const late=Date.UTC(2026,11,20,23,50),b=JSON.parse(JSON.stringify(after(late,0.0045)));
  assert.match(await tryBuy(b,late+20*60000),/sold at a loss/);
});
test('L4. a blocked coin does not stop the scan: the next coin is bought',async()=>{
  const b=after(T0,0.0045);b.last=null;const clock=installClock(T0+5000);
  try{
    const scan=p=>[{...coin(A,p),buys:60},coin('C'.repeat(40),p)];
    const run=rows=>step(b,rows,async()=>true,async m=>rows.find(r=>r.mint===m),()=>true);
    await run(scan(0.005));clock.set(T0+10000);assert.equal(await run(scan(0.00505)),'Buy: rising momentum');
    assert.equal(b.pos.mint,'C'.repeat(40));
  }finally{clock.restore();}
});
test('L5. the block belongs to the book that lost: the other paper book may still buy',async()=>{
  const lost=after(T0,0.0045),shadow=book(55),clock=installClock(T0+5000);
  try{
    const scan=async p=>{const q=coin(A,p),feed={quotes:()=>[q],quote:()=>q,coins:()=>[],status:()=>({up:true})};
      return scanBoth({b:lost,feed,dex:[],feedUp:true,shadow});};
    await scan(0.005);clock.set(T0+10000);await scan(0.00505);
    assert.equal(lost.pos,null);assert.equal(shadow.pos?.mint,A);
  }finally{clock.restore();}
});
test('L6. replay follows the same rule on the time of the recording',async()=>{
  const ev=[],tick=(s,rows)=>ev.push({t:T0+s*1000,type:'tick',data:{feedUp:true,blocked:[],rows:rows.map(([m,p])=>({...coin(m,p),at:T0+s*1000,priceAt:T0+s*1000}))}});
  tick(0,[[A,0.005]]);tick(5,[[A,0.00505]]);tick(10,[[A,0.004]]);      // A: bought, stopped out
  tick(15,[[B,0.005]]);tick(20,[[B,0.00505]]);tick(25,[[B,0.0065]]);   // B: bought, sold with profit
  tick(30,[[A,0.005]]);tick(35,[[A,0.00505]]);                         // A again, 25 s after its loss
  tick(3700,[[A,0.005]]);tick(3705,[[A,0.00505]]);                     // and after an hour
  const log=(await replayRun(ev)).sets.default.book.log.filter(f=>f.side==='buy').map(f=>[f.mint[0],(f.time-T0)/1000]);
  assert.deepEqual(log,[['A',5],['B',20],['A',3705]]);
});
test('L7. the real-money paths are unchanged: an order function still gets the coin',async()=>{
  for(const opts of [{},{usd:true}]){
    const sent=[],b=after(T0,0.0045);
    await tryBuy(b,T0+10000,{order:async(q,side)=>{sent.push(side);},opts});
    assert.deepEqual(sent,['buy']);
  }
});
test('L8. the desk says why the coin is skipped and for how long',()=>{
  const clock=installClock(T0+15*60000);
  try{assert.match(report(after(T0,0.0045),[coin(A,0.005)],{up:true}).picks.why,/sold at a loss.*45 min left/);}finally{clock.restore();}
});
