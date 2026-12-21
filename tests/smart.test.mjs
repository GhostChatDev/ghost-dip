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

test('the model the desk shows is the model the AI request really sends (risk, execution and exit calls)',async()=>{
  const {ask}=await import('../roles.mjs');
  const {report}=await import('../desk.mjs');
  const {book}=await import('../strategy.mjs');
  const sent=[];
  const api=async(url,o)=>{sent.push(JSON.parse(o.body).model);return {ok:true,json:async()=>({usage:{cost:0.0001,prompt_tokens:1,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:'OK'}}]})};};
  const ai={spent:0,log:[],pending:null};
  for(const id of ['risk','execution','exit'])await ask(ai,id,{mint:'m',cap:9000,buys:30,sells:5,change:10,volume:900},'key',()=>{},api);
  assert.equal(sent.length,3);
  const shown=report(book(100),[]).model;
  assert.ok(sent.every(m=>m===shown),'desk shows '+shown+' but calls went to '+sent.join(','));
  assert.equal(shown,'deepseek/deepseek-v4.1-flash-1214','the published DeepSeek id you chose');
});

test('the page has no model id typed in: it shows what the server reports',async()=>{
  const {deskPage}=await import('../deskpage.mjs');
  assert.ok(!deskPage.includes('deepseek/deepseek-v4.1-flash-1214'));
});

test('with a wallet list, paper buys need a smart wallet; the AI is not asked without one and the reason is kept',async()=>{
  const {smartApprove}=await import('../zone.mjs');
  let asked=0;const gate=async()=>{asked++;return true;};
  const st={};
  const ap=smartApprove(gate,true,true,st);
  assert.equal(await ap({mint:'m',smart:0}),false);
  assert.equal(st.blocked,'m','the refused coin is remembered so the desk can say why');
  assert.equal(await ap({mint:'m'}),false);
  assert.equal(asked,0);
  assert.equal(await ap({mint:'m',smart:1}),true);
  assert.equal(asked,1);assert.equal(st.blocked,null);
});

test('with no wallet list the rule is off, so a fresh server can still trade and reach 200 closes',async()=>{
  const {smartApprove}=await import('../zone.mjs');
  let asked=0;const ap=smartApprove(async()=>{asked++;return true;},true,false,{});
  assert.equal(await ap({mint:'m',smart:0}),true);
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
