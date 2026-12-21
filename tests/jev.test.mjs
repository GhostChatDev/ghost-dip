// The decision step. It was TypeSafe Jev on the Decisions API; it is now Grok 4.7 on normal chat completions.
import test from 'node:test';
import assert from 'node:assert/strict';
import {gate} from '../strategy.mjs';
import {ask,GROK_MODEL,MODEL} from '../roles.mjs';

const mint='So11111111111111111111111111111111111111112';
const quote=()=>({mint,price:1e-5,cap:10000,at:Date.now(),buys:30,sells:5,change:10,volume:900});
const ok=body=>({ok:true,json:async()=>body});
const dsReply=word=>ok({usage:{cost:0.0002,prompt_tokens:30,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:word}}]});

test('the decision is a Grok chat answer, billed at its real cost',async()=>{
  const ai={spent:0,log:[]};let sent;
  const pass=await ask(ai,'decision',quote(),'key',()=>{},async(url,o)=>{sent={url,body:JSON.parse(o.body)};return dsReply('BUY');});
  assert.equal(pass,true);
  assert.equal(sent.url,'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(sent.body.model,GROK_MODEL);assert.equal(GROK_MODEL,'x-ai/grok-4.7');
  assert.equal(sent.body.plugins,undefined,'the decision does not search the web');
  assert.deepEqual(JSON.parse(sent.body.messages[1].content),{cap:10000,buys:30,sells:5,change:10,volume:900});
  assert.equal(JSON.stringify(sent.body).includes(mint),false,'no coin address or name is sent');
  assert.equal(ai.spent,0.0002);assert.equal(ai.pending,null);
  assert.equal(ai.log[0].role,'decision');assert.equal(ai.log[0].said,'BUY');
});

test('the decision says no on any other word and locks an unknown charge',async()=>{
  const ai={spent:0,log:[]};
  assert.equal(await ask(ai,'decision',quote(),'key',()=>{},async()=>dsReply('WAIT')),false);
  const lost={spent:0,log:[]};
  await assert.rejects(ask(lost,'decision',quote(),'key',()=>{},async()=>ok({choices:[]})));
  assert.ok(lost.pending,'unknown charge kept for review');
});

test('the buy path calls only chat completions: Grok decides, DeepSeek gives the execution go',async()=>{
  const ai={spent:0,log:[]};const urls=[];const chats=['CLEAR','BUY','OK','GO','ARMED'];
  const g=gate(ai,'key',()=>{},()=>true,async url=>{urls.push(url);return dsReply(chats[urls.length-1]??'x');});
  assert.equal(await g(quote()),true);
  assert.equal(urls.length,5);
  assert.ok(urls.every(u=>u==='https://openrouter.ai/api/v1/chat/completions'),'the Decisions API is not used');
  assert.deepEqual(ai.log.map(l=>l.model),[GROK_MODEL,GROK_MODEL,MODEL,MODEL,MODEL]);
  assert.equal(ai.log.find(l=>l.role==='execution').said,'GO','DeepSeek V4.1 Flash 1214 gives the execution go');
  assert.equal(ai.log.find(l=>l.role==='decision').model,'x-ai/grok-4.7','Grok is the decision model');
});
