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

test('the analyst gets the call count and the smart wallet count',async()=>{
  let sent=null;
  const api=async(url,o)=>{sent=JSON.parse(o.body);return {ok:true,json:async()=>({usage:{cost:0.0001,prompt_tokens:1,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:'BUY'}}]})};};
  const ai={spent:0,log:[],pending:null};
  const pass=await ask(ai,'decision',{mint:'m',cap:9000,buys:30,sells:5,change:10,volume:900,smart:2},'key',()=>{},api);
  assert.equal(pass,true);
  const body=JSON.parse(sent.messages[1].content);
  assert.equal(body.buys,30);assert.equal(body.smartWalletBuys,2);
});
