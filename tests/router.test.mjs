import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {b58enc} from '../auth.mjs';
import {loadBotKey} from '../botkey.mjs';
import {botBook,checkSwap,swap} from '../usdcbot.mjs';
import {buildTx} from './txfixture.mjs';

// The bot wallet signs only the Jupiter program on its list (Metis). Jupiter's newer order answers carry a `router` field,
// and another router (JupiterZ, Dflow, OKX) can name another program in the transaction. Such an order is refused on
// purpose, before anything is signed or sent. Made-up keys and a stand-in network only; no real money.
const mint='A'.repeat(40)+'pump';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const pub=publicKey.export({format:'der',type:'spki'}).subarray(-32);
const key=loadBotKey(b58enc(Buffer.concat([privateKey.export({format:'der',type:'pkcs8'}).subarray(-32),pub])));
const metisTx=buildTx(pub).toString('base64'); // names only the Jupiter program
const other=Buffer.alloc(32,9);
const otherTx=buildTx(pub,{extra:[other],ixs:[{prog:other,accts:[0],data:Buffer.from([7])}]}).toString('base64');
const ask={taker:key.address,inMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',outMint:mint,amount:'1000000'};
const order=o=>({inputMint:ask.inMint,outputMint:ask.outMint,taker:key.address,inAmount:ask.amount,outAmount:'2500000000',slippageBps:100,transaction:metisTx,requestId:'req-1',lastValidBlockHeight:'1000',...o});
const reply=d=>({ok:true,json:async()=>d});
const net=o=>{
  const calls={order:0,execute:0,urls:[]};
  const api=async url=>{
    if(url.includes('/order?')){calls.order++;calls.urls.push(url);return reply(o);}
    if(url.includes('/execute')){calls.execute++;return reply({status:'Success'});}
    return reply({result:null});
  };
  return {calls,api};
};
const buy=(b,n)=>swap(b,{side:'buy',mint,usd:1,reason:'rising momentum',q:{price:0.0004}},{key,jupKey:'k',api:n.api,save:()=>{}});

test('checkSwap: only an order through Metis (the Jupiter program on the list) may be signed',()=>{
  assert.equal(checkSwap(order({router:'metis'}),ask),'');
  for(const router of ['jupiterz','dflow','okx','',null,undefined,7])
    assert.match(checkSwap(order({router}),ask),/not Metis/,'router '+String(router));
});
test('swap: an order through another router is refused before signing; nothing is saved or sent',async()=>{
  for(const router of ['jupiterz','dflow','okx',undefined]){
    const n=net(order({router})),b=botBook();
    const r=await buy(b,n);
    assert.equal(r.ok,false);assert.match(r.why,/not Metis/);
    assert.equal(b.pending,null,'no pending order');assert.equal(b.spent,0);
    assert.equal(n.calls.execute,0,'nothing was sent to Jupiter execute');
  }
});
test('swap: a Metis answer whose transaction names another program is still refused by the bytes',async()=>{
  const n=net(order({router:'metis',transaction:otherTx})),b=botBook();
  const r=await buy(b,n);
  assert.equal(r.ok,false);assert.match(r.why,/unknown program/);
  assert.equal(b.pending,null,'no pending order');assert.equal(b.spent,0);
  assert.equal(n.calls.execute,0,'nothing was sent to Jupiter execute');
});
test('swap: the order asks Jupiter for Metis only, so a normal answer is not refused for naming another router',async()=>{
  const n=net(order({router:'metis'})),b=botBook();
  assert.equal((await buy(b,n)).ok,true);
  const q=new URL(n.calls.urls[0]).searchParams;
  assert.equal(q.get('excludeRouters'),'jupiterz,dflow,okx');
  assert.equal(q.get('taker'),key.address);
});
test('swap: a Metis order is signed, saved as pending and sent once',async()=>{
  const n=net(order({router:'metis'})),b=botBook();
  const r=await buy(b,n);
  assert.equal(r.ok,true,r.why);
  assert.equal(r.order.router,'metis');
  assert.equal(n.calls.execute,1);
  assert.equal(b.spent,1);
  assert.equal(typeof b.pending.signature,'string');
});
