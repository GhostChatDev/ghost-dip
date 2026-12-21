import test from 'node:test';
import assert from 'node:assert/strict';
import {gate} from '../strategy.mjs';

const mint='So11111111111111111111111111111111111111112';
const quote=()=>({mint,name:'Test Coin',cap:10000,buys:30,sells:5,change:10,volume:900});
const ok=body=>({ok:true,json:async()=>body});
const chat=word=>ok({usage:{cost:0.0001,prompt_tokens:30,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:word}}]});
// One fake OpenRouter: every call is a chat completion. It keeps what was sent and the model and job of each call.
const fake=words=>{
  const calls=[],sent=[];
  const api=async(url,o)=>{
    const body=JSON.parse(o.body);sent.push(body);
    calls.push(body.model.split('/').pop()+':'+body.messages[0].content.split(' ')[0]);
    return chat(words[calls.length-1]??'x');
  };
  return {api,calls,sent};
};

test('gate: research, decision, risk, execution and exit must all pass; a no stops the rest',async()=>{
  const run=async words=>{
    const ai={spent:0,log:[]};const f=fake(words);
    const pass=await gate(ai,'key',()=>{},()=>true,f.api)(quote());
    return {pass,calls:f.calls,sent:f.sent,ai};
  };
  const yes=await run(['CLEAR','BUY','OK','GO','ARMED']);
  assert.equal(yes.pass,true);
  assert.deepEqual(yes.calls,['grok-4.7:Research','grok-4.7:You','deepseek-v4.1-flash-1214:You','deepseek-v4.1-flash-1214:You','deepseek-v4.1-flash-1214:You']);
  assert.match(yes.calls[0],/^grok-4\.7:/,'Grok researches');assert.match(yes.calls[1],/^grok-4\.7:/,'Grok decides');
  assert.deepEqual(yes.ai.log.map(l=>l.role),['research','decision','risk','execution','exit']);
  assert.deepEqual(yes.ai.log.map(l=>l.model),['x-ai/grok-4.7','x-ai/grok-4.7','deepseek/deepseek-v4.1-flash-1214','deepseek/deepseek-v4.1-flash-1214','deepseek/deepseek-v4.1-flash-1214']);
  assert.ok(yes.ai.log.every(l=>l.pass),'every logged step passed');
  assert.equal(yes.ai.log[1].said,'BUY');assert.equal(yes.ai.log[3].said,'GO','DeepSeek gives the execution go');
  assert.ok(Math.abs(yes.ai.spent-0.0005)<1e-12,'five real costs counted');
  assert.equal(yes.sent[1].messages[1].content.includes(mint),false,'the decision never sees the coin address');
  assert.equal(yes.sent[2].plugins,undefined,'risk does not search the web');
  const no=await run(['CLEAR','BUY','DENY','GO','ARMED']);
  assert.equal(no.pass,false);assert.equal(no.calls.length,3,'execution and exit are not asked after a risk denial');
  assert.equal(no.ai.log.length,3);assert.equal(no.ai.log.at(-1).pass,false);
  const wait=await run(['CLEAR','WAIT','OK','GO','ARMED']);
  assert.equal(wait.pass,false);assert.equal(wait.calls.length,2,'a decision no stops before risk');
  assert.equal(wait.ai.log[1].said,'WAIT');assert.equal(wait.ai.log[1].pass,false);
  const risky=await run(['RISK','BUY','OK','GO','ARMED']);
  assert.equal(risky.pass,false);assert.equal(risky.calls.length,1,'a research no stops everything');
});

test('gate: an unknown charge or a timeout turns AI off for this entry, then rules-only until the owner turns AI back on',async()=>{
  const ai={spent:0,log:[]};let calls=0;
  const g=gate(ai,'key',()=>{},()=>true,async()=>{calls++;if(calls===2)return ok({choices:[]});return chat('CLEAR');});
  assert.equal(await g(quote()),false,'an unknown charge is never a buy');
  assert.equal(ai.off,true);assert.ok(ai.pending);
  assert.equal(await g(quote()),true,'rules only from now on');assert.equal(calls,2,'the models are not asked again');
  assert.ok(ai.pending,'the unknown charge is still kept for review');
  const slow={spent:0,log:[]};let tries=0;
  const t=gate(slow,'key',()=>{},()=>true,async()=>{tries++;throw Error('timeout');});
  assert.equal(await t(quote()),false,'a timeout is never a buy');assert.equal(slow.off,true);assert.equal(tries,1);
  assert.equal(await t(quote()),true,'rules only after a timeout');
});

test('gate: AI never switched on is the rules-only start (no call, no charge)',async()=>{
  const ai={spent:0,log:[]};let calls=0;
  const g=gate(ai,'key',()=>{},()=>false,async()=>{calls++;return chat('CLEAR');});
  assert.equal(await g(quote()),true);assert.equal(calls,0);assert.equal(ai.off,undefined);
  assert.equal(ai.log.length,0);assert.equal(ai.spent,0);
});
