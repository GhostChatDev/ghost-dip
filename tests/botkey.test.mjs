import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createPublicKey,verify} from 'node:crypto';
import {b58enc} from '../auth.mjs';
import {loadBotKey,signTransaction} from '../botkey.mjs';
import {buildTx} from './txfixture.mjs';

// A made-up keypair in the Solana layout: 32-byte seed + 32-byte public key.
const make=()=>{
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const seed=privateKey.export({format:'der',type:'pkcs8'}).subarray(-32);
  const pub=publicKey.export({format:'der',type:'spki'}).subarray(-32);
  return {secret:b58enc(Buffer.concat([seed,pub])),pub,address:b58enc(pub)};
};
// A versioned transaction shaped like Jupiter's (built in the real layout by tests/txfixture.mjs): 1 signature slot (zeros),
// version byte, header, 2 accounts, then the Jupiter program index, one instruction and an empty lookup-table list.
const tx=(payer,n=1)=>buildTx(payer,{signers:n,extra:[Buffer.alloc(32,7)]});

test('a good secret loads and gives the right address; a wrong one does not',()=>{
  const k=make(),key=loadBotKey(k.secret);
  assert.equal(key.address,k.address);
  assert.equal(loadBotKey(''),null);assert.equal(loadBotKey('abc'),null);assert.equal(loadBotKey(undefined),null);
  const other=make();
  const mixed=b58enc(Buffer.concat([Buffer.from(k.secret?Buffer.alloc(32,1):[]),other.pub]));
  assert.equal(loadBotKey(mixed),null,'public half must match the seed');
});
test('the signature is real: it verifies against the message with the bot public key',()=>{
  const k=make(),key=loadBotKey(k.secret),raw=tx(k.pub);
  const r=signTransaction(raw.toString('base64'),key);
  const out=Buffer.from(r.signed,'base64');
  const sig=out.subarray(1,65),msg=out.subarray(65);
  assert.ok(verify(null,msg,createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),k.pub]),format:'der',type:'spki'}),sig));
  assert.equal(r.signature,b58enc(sig));
  assert.deepEqual(out.subarray(65),raw.subarray(65),'the message is not changed');
});
test('it refuses a transaction whose fee payer is another wallet, and broken input',()=>{
  const k=make(),key=loadBotKey(k.secret),other=make();
  assert.throws(()=>signTransaction(tx(other.pub).toString('base64'),key),/not the fee payer/);
  assert.throws(()=>signTransaction('',key));
  assert.throws(()=>signTransaction('!!!',key));
  assert.throws(()=>signTransaction(tx(k.pub,2).toString('base64').slice(0,60),key));
  assert.throws(()=>signTransaction(tx(k.pub).toString('base64'),null));
});
test('a second signer slot (a market maker) is left empty for Jupiter to fill',()=>{
  const k=make(),key=loadBotKey(k.secret),raw=tx(k.pub,2);
  const out=Buffer.from(signTransaction(raw.toString('base64'),key).signed,'base64');
  assert.ok(!out.subarray(1,65).equals(Buffer.alloc(64)),'slot 0 signed');
  assert.ok(out.subarray(65,129).equals(Buffer.alloc(64)),'slot 1 untouched');
});
