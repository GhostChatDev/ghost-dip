import test from 'node:test';
import assert from 'node:assert/strict';
import {gate} from '../strategy.mjs';

const mint='So11111111111111111111111111111111111111112';
const quote=()=>({mint,name:'Test Coin',cap:10000,buys:30,sells:5,change:10,volume:900});
const ok=body=>({ok:true,json:async()=>body});
const chat=word=>ok({usage:{cost:0.0001,prompt_tokens:30,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:word}}]});
const jevReply=p=>ok({usage:{cost:0.0001},answers:{buy:{type:'noul',noul:p}}});
// One fake OpenRouter that answers both APIs by their address: /decisions is Jev, /chat/completions is DeepSeek.
const fake=say=>{
  const calls=[];
  const api=async(url,o)=>{
    const body=JSON.parse(o.body);calls.push(url.endsWith('/decisions')?'jev':'chat:'+body.messages[0].content.split(' ')[0]);
    return url.endsWith('/decisions')?jevReply(say.jev):chat(say.chat?.shift()??'x');
  };
  return {api,calls};
};
const wordOf={research:'CLEAR',risk:'OK',execution:'GO',exit:'ARMED'};

test('gate: research, Jev decision, risk, execution and exit must all pass; a no stops the rest',async()=>{
  const run=async say=>{
    const ai={spent:0,log:[]};const f=fake(say);
    const pass=await gate(ai,'key',()=>{},()=>true,f.api)(quote());
    return {pass,calls:f.calls,ai};
  };
  const yes=await run({jev:0.9,chat:['CLEAR','OK','GO','ARMED']});
  assert.equal(yes.pass,true);
  assert.deepEqual(yes.calls,['chat:Research','jev','chat:You','chat:You','chat:You'],'DeepSeek researches, Jev decides, DeepSeek does risk, execution and exit');
  assert.deepEqual(yes.ai.log.map(l=>l.role),['research','decision','risk','execution','exit']);
  assert.deepEqual(yes.ai.log.map(l=>l.model),['deepseek/deepseek-v4.1-flash-1214','typesafe/jev-1.16','deepseek/deepseek-v4.1-flash-1214','deepseek/deepseek-v4.1-flash-1214','deepseek/deepseek-v4.1-flash-1214']);
  assert.equal(yes.ai.log[1].p,0.9);assert.equal(yes.ai.log[1].said,'p=0.90');
  assert.ok(Math.abs(yes.ai.spent-0.0005)<1e-12,'five real costs counted');
  const no=await run({jev:0.9,chat:['CLEAR','DENY','GO','ARMED']});
  assert.equal(no.pass,false);assert.equal(no.calls.length,3,'execution and exit are not asked after a risk denial');
  const low=await run({jev:0.4,chat:['CLEAR','OK','GO','ARMED']});
  assert.equal(low.pass,false);assert.equal(low.calls.length,2,'a Jev no stops before risk');
  assert.equal(low.ai.log[1].pass,false);
});

test('gate: an unknown charge turns AI off for this entry, then rules-only',async()=>{
  const ai={spent:0,log:[]};let calls=0;
  const g=gate(ai,'key',()=>{},()=>true,async()=>{calls++;if(calls===2)return ok({choices:[]});return chat('CLEAR');});
  assert.equal(await g(quote()),false,'a missing Jev answer is never a buy');
  assert.equal(ai.off,true);assert.ok(ai.pending);
  assert.equal(await g(quote()),true,'rules only from now on');assert.equal(calls,2);
});

test('gate: the execution go comes from DeepSeek, the decision from Jev, and nothing else is called',async()=>{
  const ai={spent:0,log:[]};const urls=[];const chats=['CLEAR','OK','GO','ARMED'];
  const g=gate(ai,'key',()=>{},()=>true,async url=>{urls.push(url);return url.endsWith('/decisions')?jevReply(0.9):chat(chats[urls.filter(u=>u.endsWith('/chat/completions')).length-1]??'x');});
  assert.equal(await g(quote()),true);
  assert.deepEqual(urls.map(u=>u.endsWith('/decisions')?'jev':'chat'),['chat','jev','chat','chat','chat'],'DeepSeek research, Jev decision, DeepSeek risk, execution, exit');
  assert.equal(ai.log[3].role,'execution');assert.equal(ai.log[3].said,'GO');
  assert.equal(ai.log[3].model,'deepseek/deepseek-v4.1-flash-1214','DeepSeek is the model that gives the execution go');
  assert.equal(ai.log[1].model,'typesafe/jev-1.16','Jev is the decision model');
});
