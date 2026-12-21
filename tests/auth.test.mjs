import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createAuth,b58enc,b58dec,message} from '../auth.mjs';
import {desk} from '../desk.mjs';

const pair=()=>{
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  const address=b58enc(publicKey.export({format:'der',type:'spki'}).subarray(-32));
  return {address,sig:text=>b58enc(sign(null,Buffer.from(text),privateKey))};
};

test('base58 round trip',()=>{
  const buf=Buffer.from([0,0,1,2,255]);
  assert.deepEqual(b58dec(b58enc(buf)),buf);
  assert.equal(b58dec('0OIl'),null);
});

test('the owner wallet signs in once; a wrong wallet, bad signature, or reused nonce is refused',()=>{
  const me=pair(),other=pair();
  const auth=createAuth({owner:me.address});
  let c=auth.challenge();
  const token=auth.login({address:me.address,nonce:c.nonce,signature:me.sig(c.message)});
  assert.ok(token);assert.ok(auth.isSession(token));assert.equal(auth.isSession('nope'),false);
  assert.equal(auth.login({address:me.address,nonce:c.nonce,signature:me.sig(c.message)}),null,'a nonce works once');
  c=auth.challenge();
  assert.equal(auth.login({address:other.address,nonce:c.nonce,signature:other.sig(c.message)}),null,'not the owner');
  c=auth.challenge();
  assert.equal(auth.login({address:me.address,nonce:c.nonce,signature:other.sig(c.message)}),null,'wrong signer');
  c=auth.challenge();
  assert.equal(auth.login({address:me.address,nonce:c.nonce,signature:me.sig(message('other'))}),null,'signed another message');
  assert.equal(createAuth({}).login({address:me.address,nonce:'x',signature:'y'}),null,'no owner set: nobody signs in');
});

test('a session ends after 12 hours',()=>{
  const me=pair();let t=1000;
  const auth=createAuth({owner:me.address,now:()=>t});
  const c=auth.challenge();
  const token=auth.login({address:me.address,nonce:c.nonce,signature:me.sig(c.message)});
  assert.ok(auth.isSession(token));
  t+=12*3600000+1;
  assert.equal(auth.isSession(token),false);
});

test('desk: sign in with a wallet, then send an AI key; the key is not in /status and a stranger is refused',async t=>{
  const me=pair(),got=[];
  const {server,url}=await desk(0,()=>({cash:55}),(cmd,x)=>got.push([cmd,x]),{auth:createAuth({owner:me.address})});
  t.after(()=>server.close());
  const u=new URL(url),post=(path,body,token)=>fetch(u.origin+path,{method:'POST',headers:{origin:u.origin,'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body??{})});
  const c=await (await post('/auth/challenge')).json();
  assert.equal((await post('/auth/login',{address:me.address,nonce:c.nonce,signature:'bad'})).status,403);
  const c2=await (await post('/auth/challenge')).json();
  const {token}=await (await post('/auth/login',{address:me.address,nonce:c2.nonce,signature:me.sig(c2.message)})).json();
  assert.ok(token);
  assert.equal((await post('/aikey',{key:'sk-or-v1-'+'a'.repeat(30)})).status,403,'no session: refused');
  assert.equal((await post('/aikey',{key:'short'},token)).status,400);
  assert.equal((await post('/aikey',{key:'sk-or-v1-'+'a'.repeat(30)},token)).status,200);
  assert.deepEqual(got.map(g=>g[0]),['aikey']);
  const status=await (await post('/status',{},token)).text();
  assert.ok(!status.includes('sk-or'),'the key never comes back');
  assert.equal((await post('/stop',{},token)).status,200,'a signed-in owner can use the controls');
});
