import test from 'node:test';
import assert from 'node:assert/strict';
import {exitReason,RULES} from '../strategy.mjs';

const mint='So11111111111111111111111111111111111111112';
const entry=0.00005;
// A paper position: 100,000 coins bought at $0.00005, cost $5 with fees.
const held=()=>({pos:{mint,time:Date.now(),qty:100000,cost:5,price:entry}});
const at=(price,cap=12000)=>({mint,price,cap,at:Date.now()});

test('new defaults: take profit +20%, strict stop -8%, 10 minutes',()=>{
  assert.equal(RULES.takeProfitPct,20);assert.equal(RULES.stopLossPct,8);assert.equal(RULES.timeMs,600000);
});

test('strict stop: -7% holds, -9% sells (before the old 12% backstop)',()=>{
  assert.equal(exitReason(held(),at(entry*0.93)),null);
  assert.equal(exitReason(held(),at(entry*0.91)),'stop');
});

test('take profit counts fees: +20% price is not enough, +25% is (net gain >= 20% of $5)',()=>{
  // net = price*qty*0.99*0.9775 - 0.02 - 5. At +20%: 6*0.967725-5.02 = 0.786 < 1. At +25%: 7.5*... no: 6.25*0.967725-5.02 = 1.028 >= 1.
  assert.equal(exitReason(held(),at(entry*1.20)),null);
  assert.equal(exitReason(held(),at(entry*1.25)),'profit');
});

test('time rule still sells after 10 minutes',()=>{
  const b=held();b.pos.time=Date.now()-600001;
  assert.equal(exitReason(b,at(entry)),'time');
});
