import test from 'node:test';
import assert from 'node:assert/strict';
import {ask,pipeline,ROLES,ORDER,MODEL,GROK_MODEL,role} from '../roles.mjs';

const mint='So11111111111111111111111111111111111111112';
const quote=()=>({mint,name:'Test Coin',cap:10000,buys:30,sells:5,change:10,volume:900});
const ok=body=>({ok:true,json:async()=>body});
const reply=(word,cost=0.0001)=>ok({usage:{cost,prompt_tokens:20,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:word}}]});

test('five steps, two models: Grok researches and decides; DeepSeek does risk, execution and exit',()=>{
  assert.deepEqual(ORDER,['research','decision','risk','execution','exit']);
  assert.deepEqual(ROLES.map(r=>r.id),ORDER);
  assert.ok(ROLES.every(r=>typeof r.job==='string'&&r.job.length>20&&typeof r.word==='string'&&typeof r.model==='string'));
  assert.equal(MODEL,'deepseek/deepseek-v4.1-flash-1214','DeepSeek V4.1 Flash 1214');
  assert.equal(GROK_MODEL,'x-ai/grok-4.7','Grok 4.7');
  assert.deepEqual(ROLES.filter(r=>r.model===GROK_MODEL).map(r=>r.id),['research','decision'],'the Grok steps');
  assert.deepEqual(ROLES.filter(r=>r.model===MODEL).map(r=>r.id),['risk','execution','exit'],'the DeepSeek steps');
  assert.equal(role('execution').word,'GO','DeepSeek gives the execution go');
});

test('only the research role searches the web and sees the coin name and address',async()=>{
  const seen=[];
  const api=async(url,o)=>{seen.push(JSON.parse(o.body));return reply('CLEAR');};
  const ai={spent:0,log:[]};
  assert.equal(await ask(ai,'research',quote(),'key',()=>{},api),true);
  const words={decision:'BUY',risk:'OK',execution:'GO',exit:'ARMED'};
  assert.equal(seen[0].model,GROK_MODEL);
  assert.deepEqual(seen[0].plugins,[{id:'web',max_results:2}]);
  assert.ok(seen[0].messages[1].content.includes(mint),'research gets the address');
  assert.ok(seen[0].messages[1].content.includes('Test Coin'),'research gets the name');
  for(const id of Object.keys(words)){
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
    const ai={spent:0,log:[]};const calls=[];let n=0;
    const api=async(url,o)=>{calls.push(JSON.parse(o.body).messages[0].content.split(' ')[0]);return reply(words[n++]??'x');};
    const out=await pipeline(ai,quote(),'key',()=>{},api);
    return {...out,calls,ai};
  };
  const all=await run(['CLEAR','BUY','OK','GO','ARMED']);
  assert.equal(all.pass,true);assert.equal(all.steps.length,5);
  assert.deepEqual(all.calls,['Research','You','You','You','You']);
  assert.deepEqual(all.ai.log.map(l=>l.role),['research','decision','risk','execution','exit']);
  assert.deepEqual(all.ai.log.map(l=>l.model),[GROK_MODEL,GROK_MODEL,MODEL,MODEL,MODEL]);
  assert.ok(Math.abs(all.ai.spent-0.0005)<1e-12,'five real costs counted');
  assert.equal(all.steps[1].said,'BUY');
  const no=await run(['CLEAR','BUY','WAIT','GO','ARMED']);
  assert.equal(no.pass,false);assert.equal(no.steps.length,3,'execution and exit are not asked after a risk denial');
  assert.equal(no.ai.log.length,3);
  const wait=await run(['CLEAR','WAIT','OK','GO','ARMED']);
  assert.equal(wait.pass,false);assert.equal(wait.steps.length,2,'a decision no stops the buy before risk');
});

test('a step is never skipped: no key, a pending charge or a used-up allowance is a fail, not a pass',async()=>{
  const q=quote();let calls=0;const api=async()=>{calls++;return reply('CLEAR');};
  assert.equal((await pipeline({spent:0,log:[]},q,'',()=>{},api)).pass,false,'no key');
  assert.equal((await pipeline({spent:0.095,log:[]},q,'key',()=>{},api)).pass,false,'allowance nearly used up');
  assert.equal((await pipeline({spent:0,pending:{at:1},log:[]},q,'key',()=>{},api)).pass,false,'an unknown charge is waiting');
  assert.equal(calls,0,'no paid call in any of those cases');
});
