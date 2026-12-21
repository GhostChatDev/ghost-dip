import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {desk} from '../desk.mjs';
import {createAuth,b58enc} from '../auth.mjs';
import {nextMode} from '../mode.mjs';
import {deskPage} from '../deskpage.mjs';

const pair=()=>{
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  return {address:b58enc(publicKey.export({format:'der',type:'spki'}).subarray(-32)),sig:t=>b58enc(sign(null,Buffer.from(t),privateKey))};
};

// Finding 1: the WalletConnect adapter's connect() returns nothing and sets adapter.publicKey. A wallet that answers with
// {publicKey} (browser wallets) and one that sets publicKey on itself (WalletConnect) must both sign in.
test('sign-in reads the address from connect() or from the wallet itself',async()=>{
  const src=deskPage.slice(deskPage.lastIndexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  const start=src.indexOf('async function loginWith'),end=src.indexOf("$('signin').onclick");
  assert.ok(start>0&&end>start,'the page has its sign-in step');
  const body=src.slice(start,end);
  assert.match(body,/pk=\(conn&&conn\.publicKey\)\|\|w\.publicKey/);
  const els={who:{textContent:''},aikey:{disabled:true},aisave:{disabled:true}};
  const post=async path=>({ok:true,json:async()=>path==='/auth/challenge'?{nonce:'n',message:'m'}:{token:'t'}});
  const loginWith=new Function('post','b58','$','load','TextEncoder','window',body+';return loginWith;')(post,()=>'sig',id=>els[id],()=>{},TextEncoder,{location:{}});
  const A={toString:()=>'Abcd'+'1'.repeat(40)},B={toString:()=>'Wxyz'+'2'.repeat(40)};
  await loginWith({connect:async()=>({publicKey:A}),signMessage:async()=>({signature:new Uint8Array(64)})});
  assert.equal(els.who.textContent,'signed in Abcd…1111','browser wallet');
  await loginWith({publicKey:B,connect:async()=>undefined,signMessage:async()=>new Uint8Array(64)});
  assert.equal(els.who.textContent,'signed in Wxyz…2222','WalletConnect adapter');
  await assert.rejects(loginWith({connect:async()=>undefined}),/no address/,'no address anywhere');
});

// Finding 4: on the hosted site the admin key must not be enough to replace the owner's AI key.
test('hosted: the admin key alone cannot set the AI key; only the signed-in owner can',async t=>{
  const me=pair(),got=[];
  const admin='k'.repeat(40);
  const {server,url}=await desk(0,()=>({cash:55}),(cmd,x)=>got.push([cmd,x]),{hosted:true,adminKey:admin,auth:createAuth({owner:me.address})});
  t.after(()=>server.close());
  const u=new URL(url);
  const post=(path,body,token)=>fetch(u.origin+path,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body??{})});
  const K={key:'sk-or-v1-'+'a'.repeat(30)};
  assert.equal((await post('/aikey',K)).status,403,'a visitor');
  assert.equal((await post('/aikey',K,admin)).status,403,'the admin key alone');
  assert.equal((await post('/aikey',K,'x'.repeat(64))).status,403,'a made-up token');
  assert.deepEqual(got,[],'nothing was set');
  const c=await (await post('/auth/challenge')).json();
  const {token}=await (await post('/auth/login',{address:me.address,nonce:c.nonce,signature:me.sig(c.message)})).json();
  assert.equal((await post('/aikey',K,token)).status,200,'the owner');
  assert.deepEqual(got.map(g=>g[0]),['aikey']);
});

test('real mode cannot be switched off while a real position or order is open',()=>{
  const on={live:true,armedOk:true,gate:{ok:true},hosted:true,ack:true,owner:true,open:true};
  assert.equal(nextMode(on).live,true);
  assert.equal(nextMode({...on,open:false}).live,false);
  assert.equal(nextMode({...on,open:false,ack:false}).live,false,'and it cannot be switched on without the risk tick');
});
