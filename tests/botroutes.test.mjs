import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {desk} from '../desk.mjs';
import {createAuth,b58enc} from '../auth.mjs';

// The bot routes move real USDC, so they are for the owner's wallet session only. A visitor, the admin key alone, a wrong
// wallet and a request from another site never reach the runner.
const ADMIN='test-admin-key-0123456789abcdef'; // made-up test key
const pair=()=>{
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  return {address:b58enc(publicKey.export({format:'der',type:'spki'}).subarray(-32)),sig:t=>b58enc(sign(null,Buffer.from(t),privateKey))};
};
const open=async(t,hosted)=>{
  const me=pair(),auth=createAuth({owner:me.address}),calls=[];
  const d=await desk(0,()=>({cash:55}),(cmd,extra)=>calls.push([cmd,extra?.owner===true,extra?.ack===true]),{hosted,adminKey:ADMIN,auth});
  t.after(()=>d.server.close());
  const base='http://127.0.0.1:'+d.server.address().port;
  const c=auth.challenge();
  const token=auth.login({address:me.address,nonce:c.nonce,signature:me.sig(c.message)});
  const origin=hosted?'https://127.0.0.1:'+d.server.address().port:base;
  const post=(cmd,tok,o=origin,extra={})=>fetch(base+'/'+cmd,{method:'POST',headers:{authorization:'Bearer '+tok,origin:o,...extra}});
  return {d,base,post,token,calls,url:d.url};
};

test('hosted: /bot, /kill and /unkill refuse a visitor, the admin key alone and another site; the owner session gets through',async t=>{
  const {post,token,calls}=await open(t,true);
  for(const cmd of ['bot','kill','unkill']){
    assert.equal((await post(cmd,'')).status,403,'no key');
    assert.equal((await post(cmd,ADMIN)).status,403,'admin key alone is not the owner');
    assert.equal((await post(cmd,token,'https://example.org')).status,403,'another site');
  }
  assert.deepEqual(calls,[],'nothing reached the runner');
  assert.equal((await post('kill',token)).status,200);
  assert.equal((await post('bot',token,undefined,{'x-risk-ack':'accepted'})).status,200);
  assert.deepEqual(calls,[['kill',true,false],['bot',true,true]]);
});

test('local: the private link alone cannot use the bot routes; a wallet session can',async t=>{
  const {post,token,calls,url}=await open(t,false);
  const key=new URL(url).hash.slice(1);
  assert.equal((await post('bot',key)).status,403);
  assert.equal((await post('kill',key)).status,403);
  assert.deepEqual(calls,[]);
  assert.equal((await post('kill',token)).status,200);
  assert.deepEqual(calls,[['kill',true,false]]);
});
