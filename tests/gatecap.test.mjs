import test from 'node:test';
import assert from 'node:assert/strict';
import {gate} from '../strategy.mjs';

const quote=()=>({mint:'So11111111111111111111111111111111111111112',name:'Test Coin',cap:10000,buys:30,sells:5,change:10,volume:900});

test('gate: when the AI allowance is used up, no entry is made and no paid call is sent',async()=>{
  const ai={spent:0.095,log:[]};let calls=0;
  const g=gate(ai,'key',()=>{},()=>true,async()=>{calls++;throw Error('must not be called');});
  assert.equal(await g(quote()),false,'a buy without the models is refused');
  assert.equal(ai.off,undefined,'AI is not marked off, so the terminal keeps saying the allowance is used up');
  assert.equal(calls,0,'no paid call after the allowance is used up');
  assert.equal(await g(quote()),false,'stays refused');
});
