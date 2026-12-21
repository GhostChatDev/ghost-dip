import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createAuth,b58enc} from '../auth.mjs';
import {deskPage} from '../deskpage.mjs';

const pair=()=>{
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  return {address:b58enc(publicKey.export({format:'der',type:'spki'}).subarray(-32)),sig:t=>b58enc(sign(null,Buffer.from(t),privateKey))};
};

test('a flood of challenges cannot push out the owner\'s pending challenge',()=>{
  const me=pair(),auth=createAuth({owner:me.address});
  const mine=auth.challenge();
  for(let i=0;i<5000;i++)auth.challenge();
  const token=auth.login({address:me.address,nonce:mine.nonce,signature:me.sig(mine.message)});
  assert.ok(token,'the owner still signs in after 5000 other challenges');
  assert.equal(auth.login({address:me.address,nonce:mine.nonce,signature:me.sig(mine.message)}),null,'a used challenge is refused');
});

test('a made-up or expired challenge is refused',()=>{
  const me=pair();let t=1000;
  const auth=createAuth({owner:me.address,now:()=>t});
  const fake='99999999999.abc.def';
  assert.equal(auth.login({address:me.address,nonce:fake,signature:me.sig('Ghost Dip sign-in\nnonce: '+fake)}),null);
  const c=auth.challenge();t+=300001;
  assert.equal(auth.login({address:me.address,nonce:c.nonce,signature:me.sig(c.message)}),null,'expired');
});

test('the page text follows the mode: real mode does not say paper only',()=>{
  assert.match(deskPage,/\$\('modeline'\)\.textContent=real\?'REAL SOL/);
  assert.match(deskPage,/\$\('foot'\)\.textContent=real\?'REAL MODE/);
});
