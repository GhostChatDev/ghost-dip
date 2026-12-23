// Three fixes, tests first (no paid calls: fake AI only).
// A. ai.spent resets each day: the profit figures and the live gate need an all-time AI cost that never resets.
// B. Hosted with GHOST_AI=on but the AI is unusable at start (no key, unknown charge, daily limit reached): no buys, reason on card.
// C. AI_DAILY_USD is read on every start (a change on Render works next start).
import test from 'node:test';
import assert from 'node:assert/strict';
import {ask,aiToday,aiLimitOf,aiState} from '../roles.mjs';
import {liveGate,gate} from '../strategy.mjs';
import {report} from '../desk.mjs';
import {book} from '../strategy.mjs';

const mint='A'.repeat(44),KEY='fake';
const okCost=c=>async()=>({ok:true,json:async()=>({usage:{cost:c},choices:[{finish_reason:'stop',message:{content:'CLEAR'}}]})});

test('A. ai.total keeps the all-time AI cost while ai.spent resets each day',async()=>{
  const ai={spent:0,day:'2000-01-01',total:0,pending:null,log:[]};
  await ask(ai,'research',{mint},KEY,()=>{},okCost(0.002));
  assert.equal(ai.total,0.002,'the total is kept');
  // A new day: spend resets, the total does not.
  ai.day='2000-01-02';aiToday(ai);
  assert.equal(ai.spent,0);assert.equal(ai.total,0.002);
});

test('A. the live gate and the profit line use the all-time cost',()=>{
  const b=book(55);
  b.log.push({side:'buy',price:10,qty:0.5,fee:0.02,time:1,mode:'paper'});
  for(let i=0;i<200;i++){b.log.push({side:'sell',price:11,qty:0.5,fee:0.02,time:2+i,mode:'paper'});if(i<199)b.log.push({side:'buy',price:10,qty:0.5,fee:0.02,time:3+i,mode:'paper'});}
  const g=liveGate(b,0.5),g0=liveGate(b,0);
  assert.ok(Math.abs((g0.net-g.net)-0.5)<1e-9,'the all-time AI cost (0.5) is taken off the profit, exactly');
  assert.ok(Math.abs(g.net-(g0.net-0.5))<1e-9,'the net shown is after the all-time cost');
});

test('B. hosted, AI on, no key: the strict gate blocks every entry and says why',async()=>{
  let calls=0;const api=async()=>{calls++;return {ok:false};};
  const ai={spent:0,total:0,day:new Date().toISOString().slice(0,10),pending:null,log:[],limit:0.5};
  const g=gate(ai,'',()=>{},()=>true,api,true);
  assert.equal(await g({mint}),false,'no key: no entry');
  assert.equal(calls,0,'no paid call without a key');
  assert.ok(aiState(ai,'').why.length>0,'the reason is given');
});

test('C. the daily limit follows AI_DAILY_USD on every start',()=>{
  const was=process.env.AI_DAILY_USD;
  process.env.AI_DAILY_USD='0.75';
  try{
    assert.equal(aiLimitOf({limit:0.5}),0.5,'a saved limit is kept');
    assert.equal(aiLimitOf({}),0.75,'no saved limit: the server setting');
    assert.equal(aiLimitOf({limit:0.5})+aiLimitOf({}),1.25);
  }finally{if(was===undefined)delete process.env.AI_DAILY_USD;else process.env.AI_DAILY_USD=was;}
});

test('C. the daily limit follows AI_DAILY_USD on every start',()=>{
  const was=process.env.AI_DAILY_USD;
  process.env.AI_DAILY_USD='0.75';
  try{
    assert.equal(aiLimitOf({limit:0.5}),0.5,'a saved limit is kept');
    assert.equal(aiLimitOf({}),0.75,'no saved limit: the server setting');
  }finally{if(was===undefined)delete process.env.AI_DAILY_USD;else process.env.AI_DAILY_USD=was;}
});
