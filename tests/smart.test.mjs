import test from 'node:test';
import assert from 'node:assert/strict';
import {followed} from '../zone.mjs';
import {ask} from '../roles.mjs';

const wallet='7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const traders=[{name:'Alex',address:wallet}];

test('a followed wallet is named only when it bought the coin',()=>{
  assert.deepEqual(followed({buyers:[wallet]},traders),['Alex']);
  assert.deepEqual(followed({buyers:['other']},traders),[]);
  assert.deepEqual(followed({buyers:[wallet]},[]),[]);
});

test('a row with no feed coin (feed off, or live) gives no smart wallets and does not throw',()=>{
  assert.deepEqual(followed(undefined,traders),[]);
  assert.deepEqual(followed(null,traders),[]);
});

test('the desk names the model the agent really calls',async()=>{
  const {MODEL}=await import('../roles.mjs');
  const {report}=await import('../desk.mjs');
  const {book}=await import('../strategy.mjs');
  assert.equal(report(book(100),[]).model,MODEL);
});

test('paper buys need a smart wallet, even with an empty wallet list; the AI is not asked without one',async()=>{
  const {smartApprove}=await import('../zone.mjs');
  let asked=0;const gate=async()=>{asked++;return true;};
  const ap=smartApprove(gate,true);
  assert.equal(await ap({mint:'m',smart:0}),false);
  assert.equal(await ap({mint:'m'}),false);
  assert.equal(asked,0);
  assert.equal(await ap({mint:'m',smart:1}),true);
  assert.equal(asked,1);
});

test('the analyst gets the call count and the smart wallet count',async()=>{
  let sent=null;
  const api=async(url,o)=>{sent=JSON.parse(o.body);return {ok:true,json:async()=>({usage:{cost:0.0001,prompt_tokens:1,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:'BUY'}}]})};};
  const ai={spent:0,log:[],pending:null};
  const pass=await ask(ai,'decision',{mint:'m',cap:9000,buys:30,sells:5,change:10,volume:900,smart:2},'key',()=>{},api);
  assert.equal(pass,true);
  const body=JSON.parse(sent.messages[1].content);
  assert.equal(body.buys,30);assert.equal(body.smartWalletBuys,2);
});
