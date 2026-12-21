import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {desk} from '../desk.mjs';
import {createAuth,b58enc} from '../auth.mjs';

// Hostile case 4: /kill on the hosted desk with the owner token but Origin https://example.org, and with the admin key alone.
// Both must be 403 and the kill state must not change (not even when the owner already killed once).
const ADMIN='test-admin-key-0123456789abcdef';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const address=b58enc(publicKey.export({format:'der',type:'spki'}).subarray(-32));
const {publicKey:p2,privateKey:k2}=generateKeyPairSync('ed25519');
const otherAddress=b58enc(p2.export({format:'der',type:'spki'}).subarray(-32));

test('hostile-4: /kill from another site or with the admin key alone is refused and changes nothing',async t=>{
  const auth=createAuth({owner:address}),calls=[];
  const d=await desk(0,()=>({cash:55,bot:{on:true,armed:true,address:'B'.repeat(44),kill:false}}),(cmd,extra)=>calls.push([cmd,extra?.owner===true]),{hosted:true,adminKey:ADMIN,auth});
  t.after(()=>d.server.close());
  const base='http://127.0.0.1:'+d.server.address().port,origin='https://'+new URL(base).host;
  const c=auth.challenge(),token=auth.login({address,nonce:c.nonce,signature:b58enc(sign(null,Buffer.from(c.message),privateKey))});
  for(const cmd of ['kill','unkill']){
    assert.equal((await fetch(base+'/'+cmd,{method:'POST',headers:{authorization:'Bearer '+token,origin:'https://example.org'}})).status,403,cmd+' from another site');
    assert.equal((await fetch(base+'/'+cmd,{method:'POST',headers:{authorization:'Bearer '+ADMIN,origin}})).status,403,cmd+' with the admin key alone');
  }
  // a second wallet that is not the owner, with the right origin
  const c2=auth.challenge(),token2=auth.login({address:otherAddress,nonce:c2.nonce,signature:b58enc(sign(null,Buffer.from(c2.message),k2))});
  assert.equal((await fetch(base+'/kill',{method:'POST',headers:{authorization:'Bearer '+token2,origin}})).status,403,'another wallet');
  assert.deepEqual(calls,[],'nothing reached the runner: the kill state did not change');
  const s=await (await fetch(base+'/status',{method:'POST',headers:{authorization:'Bearer '+token}})).json();
  assert.equal(s.bot.kill,false);
});
