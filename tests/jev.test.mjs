import test from 'node:test';
import assert from 'node:assert/strict';
import {jev,gate,JEV_MODEL} from '../strategy.mjs';

const mint='So11111111111111111111111111111111111111112';
const quote=()=>({mint,price:1e-5,cap:10000,at:Date.now(),buys:30,sells:5,change:10,volume:900});
const ok=body=>({ok:true,json:async()=>body});
const jevReply=p=>ok({usage:{cost:0.0001},answers:{buy:{type:'noul',noul:p}}});
const dsReply=word=>ok({usage:{cost:0.0002,prompt_tokens:30,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:word}}]});

test('jev sends a typed decision to the Decisions API and bills the real cost',async()=>{
  const ai={spent:0,log:[]};let sent;
  const pass=await jev(ai,quote(),'key',()=>{},async(url,o)=>{sent={url,body:JSON.parse(o.body)};return jevReply(0.9);});
  assert.equal(pass,true);
  assert.equal(sent.url,'https://openrouter.ai/api/v1/decisions');
  assert.equal(sent.body.model,'typesafe/jev-1.16');assert.equal(JEV_MODEL,'typesafe/jev-1.16');
  assert.equal(sent.body.questions.buy.type,'noul');
  assert.equal(JSON.stringify(sent.body).includes(mint),false,'no coin address or text is sent');
  assert.equal(ai.spent,0.0001);assert.equal(ai.pending,null);
});

test('jev says no under the threshold and locks an unknown charge',async()=>{
  const ai={spent:0,log:[]};
  assert.equal(await jev(ai,quote(),'key',()=>{},async()=>jevReply(0.4)),false);
  const lost={spent:0,log:[]};
  await assert.rejects(jev(lost,quote(),'key',()=>{},async()=>ok({answers:{}})));
  assert.ok(lost.pending,'unknown charge kept for review');
});

test('the buy path is DeepSeek only: the Decisions API (Jev) is never called',async()=>{
  const ai={spent:0,log:[]};const urls=[];
  const g=gate(ai,'key',()=>{},()=>true,async url=>{urls.push(url);return dsReply('CLEAR');});
  assert.equal(await g(quote()),false,'one word alone is not a buy: research passes, decision needs BUY');
  assert.equal(urls.length,2);assert.ok(urls.every(u=>u.endsWith('/chat/completions')));
  assert.equal(urls.some(u=>u.endsWith('/decisions')),false);
});
