import test from 'node:test';
import assert from 'node:assert/strict';
import {ask,pipeline,ROLES,MODEL} from '../roles.mjs';

const mint='So11111111111111111111111111111111111111112';
const quote=()=>({mint,name:'Test Coin',cap:10000,buys:30,sells:5,change:10,volume:900});
const ok=body=>({ok:true,json:async()=>body});
const reply=(word,cost=0.0001)=>ok({usage:{cost,prompt_tokens:20,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:word}}]});

test('five DeepSeek roles, one model, each with its own job and word',()=>{
  assert.deepEqual(ROLES.map(r=>r.id),['research','decision','risk','execution','exit']);
  assert.ok(ROLES.every(r=>typeof r.job==='string'&&r.job.length>20&&typeof r.word==='string'));
  assert.equal(MODEL,'deepseek/deepseek-v4.1-flash-1214');
});

test('only the research role searches the web and sees the coin name and address',async()=>{
  const seen=[];
  const api=async(url,o)=>{seen.push(JSON.parse(o.body));return reply('CLEAR');};
  const ai={spent:0,log:[]};
  assert.equal(await ask(ai,'research',quote(),'key',()=>{},api),true);
  const words={decision:'BUY',risk:'OK',execution:'GO',exit:'ARMED'};
  assert.equal(seen[0].model,MODEL);
  assert.deepEqual(seen[0].plugins,[{id:'web',max_results:2}]);
  assert.ok(seen[0].messages[1].content.includes(mint),'research gets the address');
  assert.ok(seen[0].messages[1].content.includes('Test Coin'),'research gets the name');
  for(const id of ['decision','risk','execution','exit']){
    seen.length=0;
    assert.equal(await ask(ai,id,quote(),'key',()=>{},async(url,o)=>{seen.push(JSON.parse(o.body));return reply(words[id]);}),true,id);
    assert.equal(seen[0].plugins,undefined,id+' does not search the web');
    assert.equal(seen[0].messages[1].content.includes(mint),false,id+' never sees the address');
    assert.equal(seen[0].messages[1].content.includes('Test Coin'),false,id+' never sees the name');
  }
});

test('a wrong word, a cut-off answer or an unknown cost is never a pass',async()=>{
  const ai={spent:0,log:[]};
  assert.equal(await ask(ai,'decision',quote(),'key',()=>{},async()=>reply('WAIT')),false);
  assert.equal(await ask(ai,'decision',quote(),'key',()=>{},async()=>ok({usage:{cost:0.0001},choices:[{finish_reason:'length',message:{content:'BUY'}}]})),false);
  assert.equal(await ask(ai,'decision',quote(),'key',()=>{},async()=>reply('BUY but risky')),false);
  await assert.rejects(ask(ai,'decision',quote(),'key',()=>{},async()=>ok({choices:[]})));
  assert.ok(ai.pending,'the unknown charge stays for review');
});

test('pipeline runs all five in order and stops at the first no',async()=>{
  const run=async words=>{
    const ai={spent:0,log:[]};const calls=[];
    const api=async(url,o)=>{const b=JSON.parse(o.body);calls.push(b.messages[0].content.split(' ')[0]);return reply(words[calls.length-1]??'x');};
    const out=await pipeline(ai,quote(),'key',()=>{},api);
    return {...out,calls,ai};
  };
  const all=await run(['CLEAR','BUY','OK','GO','ARMED']);
  assert.equal(all.pass,true);assert.equal(all.steps.length,5);
  assert.deepEqual(all.ai.log.map(l=>l.role),['research','decision','risk','execution','exit']);
  assert.ok(Math.abs(all.ai.spent-0.0005)<1e-12,'five real costs counted');
  const no=await run(['CLEAR','WAIT','OK','GO','ARMED']);
  assert.equal(no.pass,false);assert.equal(no.steps.length,2,'risk, execution and exit are not asked');
  assert.equal(no.ai.log.length,2);
});
