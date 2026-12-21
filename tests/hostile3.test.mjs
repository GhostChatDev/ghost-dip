import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {b58enc} from '../auth.mjs';
import {loadBotKey,signTransaction} from '../botkey.mjs';
import {botBook,swap} from '../usdcbot.mjs';
import {buildTx,prog} from '../tests/txfixture.mjs';

// Hostile case 3: a Jupiter-shaped answer whose transaction adds a token TransferChecked to another wallet, or moves
// 0.01 SOL out. The bot wallet must refuse to sign, and no pending order may be saved or sent.
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const pub=publicKey.export({format:'der',type:'spki'}).subarray(-32);
const key=loadBotKey(b58enc(Buffer.concat([privateKey.export({format:'der',type:'pkcs8'}).subarray(-32),pub])));
const mint='A'.repeat(40)+'pump',other=Buffer.alloc(32,9);
const u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;};
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;};
const good={prog:prog('jupiter'),accts:[0],data:Buffer.from([7])};
const moveTok={prog:prog('token'),accts:[1,2,0],data:Buffer.from([12,0,0,0,0,0,0,0,0,6])};
const moveSol={prog:prog('system'),accts:[0,1],data:Buffer.concat([u32(2),u64(10_000_000)])};
const transferChecked=buildTx(pub,{extra:[other],ixs:[good,moveTok]});
const solOut=buildTx(pub,{extra:[other],ixs:[good,moveSol]});
const reply=(tx)=>({ok:true,json:async()=>({inputMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',outputMint:mint,taker:key.address,inAmount:'1000000',outAmount:'2500000000',slippageBps:100,transaction:tx.toString('base64'),requestId:'req-1',lastValidBlockHeight:'1000',router:'metis'})});

for(const [name,tx,word] of [['a token TransferChecked to another wallet',transferChecked,'token instruction not allowed'],['a system transfer of 0.01 SOL',solOut,'too much SOL leaves the wallet']]){
  test('hostile-3: '+name+' is refused, nothing is signed and no pending order is saved',async()=>{
    assert.throws(()=>signTransaction(tx.toString('base64'),key),new RegExp(word));
    const b=botBook(),calls={order:0,execute:0};
    const api=async(url)=>{
      if(url.includes('/order?')){calls.order++;return reply(tx);}
      if(url.includes('/execute')){calls.execute++;return {ok:true,json:async()=>({status:'Success'})};}
      return {ok:true,json:async()=>({result:null})};
    };
    const r=await swap(b,{side:'buy',mint,usd:1,reason:'rising momentum',q:{price:0.0004}},{key,jupKey:'k',api,save:()=>{}});
    assert.equal(r.ok,false);
    assert.match(r.why,new RegExp(word));
    assert.equal(b.pending,null,'no pending order');
    assert.equal(calls.execute,0,'nothing was sent to Jupiter execute');
    assert.equal(b.spent,0);
  });
}
