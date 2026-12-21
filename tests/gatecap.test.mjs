import test from 'node:test';
import assert from 'node:assert/strict';
import {gate} from '../strategy.mjs';

const quote=()=>({mint:'So11111111111111111111111111111111111111112',name:'Test Coin',cap:10000,buys:30,sells:5,change:10,volume:900});

test('gate: when the AI allowance is used up, AI turns off and the rules decide (no more paid calls)',async()=>{
  const ai={spent:0.095,log:[]};let calls=0;
  const g=gate(ai,'key',()=>{},()=>true,async()=>{calls++;throw Error('must not be called');});
  assert.equal(await g(quote()),true,'rules-only entry is allowed');
  assert.equal(ai.off,true,'AI is off');
  assert.equal(calls,0,'no paid call after the allowance is used up');
  assert.equal(await g(quote()),true,'stays rules-only');
});
