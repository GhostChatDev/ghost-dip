import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {b58enc} from '../auth.mjs';
import {loadBotKey,signTransaction} from '../botkey.mjs';
import {checkMessage} from '../txcheck.mjs';
import {buildTx,prog} from './txfixture.mjs';

const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const pub=publicKey.export({format:'der',type:'spki'}).subarray(-32);
const key=loadBotKey(b58enc(Buffer.concat([privateKey.export({format:'der',type:'pkcs8'}).subarray(-32),pub])));
const msgOf=tx=>tx.subarray(1+64*tx[0]);
const u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;};
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;};
const sys=(type,rest=Buffer.alloc(0))=>({prog:prog('system'),accts:[0,1],data:Buffer.concat([u32(type),rest])});
const tok=(first,more=[])=>({prog:prog('token'),accts:[0,1,0],data:Buffer.from([first,...more])});
const signs=(tx)=>{try{signTransaction(tx.toString('base64'),key);return '';}catch(e){return e.message;}};
const other=Buffer.alloc(32,9); // someone else's wallet

test('a swap that only calls Jupiter, wraps SOL and closes a token account to the bot wallet is signed',()=>{
  assert.equal(signs(buildTx(pub)),'');
  const ok=buildTx(pub,{extra:[Buffer.alloc(32,9)],ixs:[
    {prog:prog('budget'),accts:[],data:Buffer.from([2,0,0,0,0])},
    sys(0,Buffer.concat([u64(2039280),u64(165),Buffer.alloc(32)])),
    tok(1),{prog:prog('token'),accts:[2,0,0],data:Buffer.from([9])}, // close: destination is the bot wallet (index 0)
    {prog:prog('jupiter'),accts:[0],data:Buffer.from([7])}]});
  assert.equal(signs(ok),'');
  assert.equal(signs(buildTx(pub,{extra:[other],ixs:[sys(2,u64(2000000))]})),'','0.002 SOL to wrap for a pool is allowed');
});
test('a USDC transfer, an approval, an authority change or a SOL drain to another address is refused',()=>{
  assert.match(signs(buildTx(pub,{extra:[other],ixs:[tok(3,[0,0,0,0,0,0,0,0])]})),/token instruction not allowed/); // Transfer
  assert.match(signs(buildTx(pub,{extra:[other],ixs:[tok(12,[0,0,0,0,0,0,0,0,6])]})),/token instruction not allowed/); // TransferChecked
  assert.match(signs(buildTx(pub,{extra:[other],ixs:[tok(4,[0,0,0,0,0,0,0,0])]})),/token instruction not allowed/); // Approve
  assert.match(signs(buildTx(pub,{extra:[other],ixs:[tok(6,[2,0])]})),/token instruction not allowed/); // SetAuthority
  assert.match(signs(buildTx(pub,{extra:[other],ixs:[sys(2,u64(1_000_000_000))]})),/too much SOL leaves the wallet/); // 1 SOL
  assert.match(signs(buildTx(pub,{extra:[other],ixs:[sys(3)]})),/system instruction not allowed/); // Assign: gives an account away
  assert.match(signs(buildTx(pub,{extra:[other],ixs:[sys(8,Buffer.alloc(8))]})),/system instruction not allowed/); // Allocate
});
test('closing a token account to another wallet, a big rent, an unknown program and extra bytes are refused',()=>{
  const closeAway=buildTx(pub,{extra:[other],ixs:[{prog:prog('token'),accts:[0,2,0],data:Buffer.from([9])}]});
  assert.match(signs(closeAway),/closed to another wallet/);
  assert.match(signs(buildTx(pub,{ixs:[sys(0,Buffer.concat([u64(900_000_000),u64(165),Buffer.alloc(32)]))]})),/too much SOL leaves the wallet/);
  assert.match(signs(buildTx(pub,{extra:[other],ixs:[{prog:other,accts:[0],data:Buffer.from([1])}]})),/unknown program/);
  const tx=buildTx(pub);
  assert.match(signs(Buffer.concat([tx,Buffer.from([1,2,3])])),/extra bytes/);
});
test('checkMessage returns a reason and never throws on broken bytes',()=>{
  assert.equal(typeof checkMessage(Buffer.alloc(5),key.address),'string');
  assert.notEqual(checkMessage(Buffer.alloc(5),key.address),'');
  assert.notEqual(checkMessage(msgOf(buildTx(pub)).subarray(0,40),key.address),'');
  assert.equal(checkMessage(msgOf(buildTx(pub)),key.address),'');
});
