import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {desk} from '../desk.mjs';
import {createAuth,b58enc} from '../auth.mjs';
import {nextBot} from '../botmode.mjs';
import {botBook} from '../usdcbot.mjs';

// Hostile case 2: the owner presses the bot switch twice (risk box ticked, no position open). First call: bot on. Second:
// back to paper. No order is sent by either. With a position or a waiting order open, the second call keeps the bot on.
const ADMIN='test-admin-key-0123456789abcdef';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const address=b58enc(publicKey.export({format:'der',type:'spki'}).subarray(-32));
const sig=t=>b58enc(sign(null,Buffer.from(t),privateKey));

async function open(t,book){
  const auth=createAuth({owner:address}),orders=[];
  const gate={ok:true,reason:'ok',closes:200};
  const control=(cmd,extra)=>{
    if(cmd!=='bot')return;
    const m=nextBot({bot:on,armedOk:true,gate,owner:extra?.owner===true,ack:extra?.ack===true,open:!!(book.pos||book.pending)});
    on=m.bot;orders.push(m.say);
  };
  let on=false;
  const d=await desk(0,()=>({cash:55,bot:{on,armed:true,address:'B'.repeat(44),funds:{usdc:5,sol:0.02},pos:book.pos,pending:book.pending,kill:book.kill,halted:false,daily:0,spent:0,closed:0,wins:0,losses:0,net:0,curve:[0],log:[],failed:0}}),
    control,{hosted:true,adminKey:ADMIN,auth});
  t.after(()=>d.server.close());
  const base='http://127.0.0.1:'+d.server.address().port;
  const c=auth.challenge(),token=auth.login({address,nonce:c.nonce,signature:sig(c.message)});
  const press=()=>fetch(base+'/bot',{method:'POST',headers:{authorization:'Bearer '+token,origin:'https://'+new URL(base).host,'x-risk-ack':'accepted'}});
  return {press,state:()=>({on,pending:book.pending,pos:book.pos}),orders};
}

test('hostile-2: two presses turn the bot on then back to paper; nothing is sent',async t=>{
  const {press,state,orders}=await open(t,botBook());
  assert.equal((await press()).status,200);
  assert.equal(state().on,true,'first press: bot on');
  assert.equal((await press()).status,200);
  assert.equal(state().on,false,'second press: back to paper');
  assert.equal(state().pending,null,'no order was created');
  assert.equal(orders.length,2);
});
test('hostile-2: with an open position the second press keeps the bot on',async t=>{
  const book=botBook();book.pos={mint:'A'.repeat(44),qty:5,cost:1,raw:'5000000',price:0.2,time:Date.now()};
  const {press,state}=await open(t,book);
  await press();assert.equal(state().on,true);
  await press();
  assert.equal(state().on,true,'an open position keeps the bot on so the exit can be managed');
  assert.deepEqual(state().pos,{mint:'A'.repeat(44),qty:5,cost:1,raw:'5000000',price:0.2,time:state().pos.time});
});
test('hostile-2: with a waiting order the second press keeps the bot on',async t=>{
  const book=botBook();book.pending={side:'buy',mint:'A'.repeat(44),usd:1,signature:'S'.repeat(80),at:Date.now()};
  const {press,state}=await open(t,book);
  await press();await press();
  assert.equal(state().on,true);
  assert.equal(state().pending.signature,'S'.repeat(80),'the waiting order is untouched');
});
