import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {desk} from '../desk.mjs';
import {createAuth,b58enc} from '../auth.mjs';
import {nextBot,canStart} from '../botmode.mjs';
import {botBook} from '../usdcbot.mjs';

// Review point 1: while the bot is on, Start runs real USDC buys, so Start is the owner's wallet session only.
// The shared admin link (and a visitor) must not be able to press it; the kill switch must still work for the owner.
const ADMIN='test-admin-key-0123456789abcdef';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const address=b58enc(publicKey.export({format:'der',type:'spki'}).subarray(-32));
const sig=t=>b58enc(sign(null,Buffer.from(t),privateKey));

async function open(t){
  const auth=createAuth({owner:address}),calls=[];
  let on=false;
  const control=(cmd,extra)=>{
    calls.push([cmd,extra?.owner===true]);
    if(cmd==='bot'){const m=nextBot({bot:on,armedOk:true,gate:{ok:true,reason:'ok',closes:200},owner:extra?.owner===true,ack:extra?.ack===true,open:false});on=m.bot;}
    if(cmd==='start'){const m=canStart({bot:on,owner:extra?.owner===true});if(m.ok)calls.push(['started',extra?.owner===true]);}
  };
  const d=await desk(0,()=>({cash:55,bot:{on,armed:true,address:'B'.repeat(44),funds:{usdc:5,sol:0.02},pos:null,pending:null,kill:false,halted:false,daily:0,spent:0,closed:0,wins:0,losses:0,net:0,curve:[0],log:[],failed:0}}),
    control,{hosted:true,adminKey:ADMIN,auth});
  t.after(()=>d.server.close());
  const base='http://127.0.0.1:'+d.server.address().port,origin='https://'+new URL(base).host;
  const c=auth.challenge(),token=auth.login({address,nonce:c.nonce,signature:sig(c.message)});
  const post=(cmd,tok,extra={})=>fetch(base+'/'+cmd,{method:'POST',headers:{authorization:'Bearer '+tok,origin,...extra}});
  return {post,calls,token,isOn:()=>on};
}

test('canStart: with the bot on only the owner may start; with the bot off anyone who reaches the desk may',()=>{
  assert.equal(canStart({bot:true,owner:true}).ok,true);
  assert.equal(canStart({bot:true,owner:false}).ok,false);
  assert.equal(canStart({bot:true,owner:undefined}).ok,false);
  assert.match(canStart({bot:true,owner:false}).say,/real USDC/);
  assert.equal(canStart({bot:false,owner:false}).ok,true);
});
test('hosted: with the bot on, Start from the admin link or a visitor never starts the loop; the owner may',async t=>{
  const {post,calls,token,isOn}=await open(t);
  assert.equal((await post('bot',token,{'x-risk-ack':'accepted'})).status,200);
  assert.equal(isOn(),true,'the owner switched the bot on');
  assert.equal((await post('stop',token)).status,200);
  calls.length=0;
  assert.equal((await post('start','')).status,403,'a visitor cannot press Start at all');
  assert.equal((await post('start',ADMIN)).status,200,'the admin link reaches the desk, but must not start the bot loop');
  assert.deepEqual(calls,[['start',false]],'the admin link Start reached the runner and did not start it');
  await post('start',token);
  assert.deepEqual(calls.at(-1),['started',true],'the owner started it');
});
