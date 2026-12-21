import test from 'node:test';
import assert from 'node:assert/strict';
import {ask,pipeline,ROLES,ORDER,MODEL} from '../roles.mjs';
import {JEV_MODEL} from '../strategy.mjs';

const mint='So11111111111111111111111111111111111111112';
const quote=()=>({mint,name:'Test Coin',cap:10000,buys:30,sells:5,change:10,volume:900});
const ok=body=>({ok:true,json:async()=>body});
const reply=(word,cost=0.0001)=>ok({usage:{cost,prompt_tokens:20,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:word}}]});
const jevReply=p=>ok({usage:{cost:0.0001},answers:{buy:{type:'noul',noul:p}}});

test('five steps, two models: DeepSeek research, risk, execution and exit; Jev decides',()=>{
  assert.deepEqual(ORDER,['research','decision','risk','execution','exit']);
  assert.deepEqual(ROLES.map(r=>r.id),ORDER);
  assert.ok(ROLES.every(r=>typeof r.job==='string'&&r.job.length>20&&typeof r.word==='string'));
  assert.equal(MODEL,'deepseek/deepseek-v4.1-flash-1214','DeepSeek V4.1 Flash 1214');
  assert.equal(JEV_MODEL,'typesafe/jev-1.16','Jev 1.16 is the decision model');
  assert.deepEqual(ROLES.filter(r=>!r.jev).map(r=>r.id),['research','risk','execution','exit'],'the DeepSeek steps');
  assert.equal(ROLES.find(r=>r.id==='decision').jev,true);
  assert.equal(ROLES.find(r=>r.id==='execution').word,'GO','DeepSeek gives the execution go');
});

test('only the research role searches the web and sees the coin name and address',async()=>{
  const seen=[];
  const api=async(url,o)=>{seen.push(JSON.parse(o.body));return reply('CLEAR');};
  const ai={spent:0,log:[]};
  assert.equal(await ask(ai,'research',quote(),'key',()=>{},api),true);
  const words={risk:'OK',execution:'GO',exit:'ARMED'};
  assert.equal(seen[0].model,MODEL);
  assert.deepEqual(seen[0].plugins,[{id:'web',max_results:2}]);
  assert.ok(seen[0].messages[1].content.includes(mint),'research gets the address');
  assert.ok(seen[0].messages[1].content.includes('Test Coin'),'research gets the name');
  for(const id of ['risk','execution','exit']){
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
  const run=async(p,words)=>{
    const ai={spent:0,log:[]};const calls=[];let n=0;
    const api=async(url,o)=>{
      if(url.endsWith('/decisions')){calls.push('jev');return jevReply(p);}
      calls.push(JSON.parse(o.body).messages[0].content.split(' ')[0]);
      return reply(words[n++]??'x');
    };
    const out=await pipeline(ai,quote(),'key',()=>{},api);
    return {...out,calls,ai};
  };
  const all=await run(0.9,['CLEAR','OK','GO','ARMED']);
  assert.equal(all.pass,true);assert.equal(all.steps.length,5);
  assert.deepEqual(all.calls,['Research','jev','You','You','You'],'DeepSeek, Jev, DeepSeek, DeepSeek, DeepSeek');
  assert.deepEqual(all.ai.log.map(l=>l.role),['research','decision','risk','execution','exit']);
  assert.ok(Math.abs(all.ai.spent-0.0005)<1e-12,'five real costs counted');
  assert.equal(all.steps[1].said,'p=0.90','Jev\'s probability is kept');
  const no=await run(0.9,['CLEAR','WAIT','GO','ARMED']);
  assert.equal(no.pass,false);assert.equal(no.steps.length,3,'execution and exit are not asked after a risk denial');
  assert.equal(no.ai.log.length,3);
  const low=await run(0.4,['CLEAR','OK','GO','ARMED']);
  assert.equal(low.pass,false);assert.equal(low.steps.length,2,'a Jev no stops the buy before risk');
});
