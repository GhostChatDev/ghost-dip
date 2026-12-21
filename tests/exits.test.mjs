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

test('take profit sells at +20% over the entry price, not before',()=>{
  assert.equal(exitReason(held(),at(entry*1.19)),null);
  assert.equal(exitReason(held(),at(entry*1.20)),'profit');
  assert.equal(exitReason(held(),at(entry*1.22)),'profit');
});

test('replay refuses 0 for takeProfitPct and stopLossPct',async()=>{
  const {loadRules}=await import('../engine.mjs');
  assert.match(loadRules('{"takeProfitPct":0}').error,/takeProfitPct/);
  assert.match(loadRules('{"stopLossPct":0}').error,/stopLossPct/);
  assert.equal(loadRules('{"takeProfitPct":15,"stopLossPct":5}').error,null);
});

test('a wider stopLossPct is used, not cut back to 12%',()=>{
  const r={...RULES,stopLossPct:15};
  assert.equal(exitReason(held(),at(entry*0.87),false,r),null,'-13% holds with a 15% stop');
  assert.equal(exitReason(held(),at(entry*0.84),false,r),'stop');
});

test('time rule still sells after 10 minutes',()=>{
  const b=held();b.pos.time=Date.now()-600001;
  assert.equal(exitReason(b,at(entry)),'time');
});
