// Second review: the AI gate is strict whenever the server asked for the AI, the decision keeps its reason,
// the unknown-charge cent counts in the all-time cost. All AI calls go to a fake: nothing is paid.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pipeline,ORDER,aiDay,aiTotal} from '../roles.mjs';
import {gate,clearAi,strictAi,aiCost} from '../strategy.mjs';

const KEY='fake-key',mint='A'.repeat(44);
const q={mint,name:'Test coin',cap:10000,buys:30,sells:10,change:20,volume:9000};
const answer=(cost=0.001,word='CLEAR')=>async()=>({ok:true,json:async()=>({usage:{cost,prompt_tokens:10,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:word}}]})});
const fresh=()=>({spent:0,day:aiDay(),pending:null,log:[]});
const save=()=>{};
const smart=()=>async(u,o)=>answer(0.001,(JSON.parse(o.body).messages[0].content.match(/one word only: (\w+)/)??[])[1])();

test('1. hosted with GHOST_AI=on: the gate is strict even when the AI cannot be used, so no buy',async()=>{
  assert.equal(strictAi({GHOST_HOSTED:'on',GHOST_AI:'on'},false),true,'strict without a key');
  assert.equal(strictAi({GHOST_HOSTED:'on'},true),true);
  const g=gate(fresh(),'',save,()=>false,smart(),strictAi({GHOST_HOSTED:'on',GHOST_AI:'on'},false));
  assert.equal(await g(q),false,'no key means no buy');
});

test('2. the saved decision carries the reason of the step that stopped the entry',async()=>{
  const ai=fresh();
  const p=await pipeline(ai,q,KEY,save,async(u,o)=>JSON.parse(o.body).messages[0].content.startsWith('Research')?answer(0.001,'RISK')():smart()(u,o));
  assert.equal(p.pass,false);
  assert.equal(p.steps[0].reason,'Web research found a scam or rug warning, or could not tell');
  assert.equal(ai.log[0].reason,'Web research found a scam or rug warning, or could not tell');
  const g=gate(ai,KEY,save,()=>true,smart(),true);
  await g(q);
  assert.equal(ai.log[0].reason.length>0,true,'the strict gate keeps the reason on the log too');
});

test('4. an unknown charge cleared adds its cent to the all-time cost too',()=>{
  const ai={...fresh(),pending:{at:1}};
  assert.equal(clearAi(ai),true);
  assert.equal(ai.spent,0.01);assert.equal(aiTotal(ai),0.01);
  ai.day='2000-01-01';aiTotal(ai);
  assert.equal(aiCost(ai),0.01,'still counted the next day');
});
