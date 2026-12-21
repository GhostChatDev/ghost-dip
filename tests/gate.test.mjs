import test from 'node:test';
import assert from 'node:assert/strict';
import {gate} from '../strategy.mjs';

const mint='So11111111111111111111111111111111111111112';
const quote=()=>({mint,name:'Test Coin',cap:10000,buys:30,sells:5,change:10,volume:900});
const ok=body=>({ok:true,json:async()=>body});
const reply=word=>ok({usage:{cost:0.0001},choices:[{finish_reason:'stop',message:{content:word}}]});
const words=['CLEAR','BUY','OK','GO','ARMED'];

test('gate: five DeepSeek roles must all pass; a no stops the rest',async()=>{
  const run=async say=>{
    const ai={spent:0,log:[]};let calls=0;
    const g=gate(ai,'key',()=>{},()=>true,async()=>{const w=say[calls]??'x';calls++;return reply(w);});
    return {pass:await g(quote()),calls,ai};
  };
  const yes=await run(words);
  assert.equal(yes.pass,true);assert.equal(yes.calls,5);
  assert.deepEqual(yes.ai.log.map(l=>l.role),words.map((_,i)=>['research','decision','risk','execution','exit'][i]));
  assert.ok(Math.abs(yes.ai.spent-0.0005)<1e-12,'five real costs counted');
  const no=await run(['CLEAR','BUY','DENY','GO','ARMED']);
  assert.equal(no.pass,false);assert.equal(no.calls,3,'execution and exit are not asked after a risk denial');
});

test('gate: an unknown charge turns AI off for this entry, then rules-only',async()=>{
  const ai={spent:0,log:[]};let calls=0;
  const g=gate(ai,'key',()=>{},()=>true,async()=>{calls++;if(calls===2)return ok({choices:[]});return reply('CLEAR');});
  assert.equal(await g(quote()),false);
  assert.equal(ai.off,true);assert.ok(ai.pending);
  assert.equal(await g(quote()),true,'rules only from now on');assert.equal(calls,2);
});
