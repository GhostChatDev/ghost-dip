import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {b58enc} from '../auth.mjs';
import {loadBotKey} from '../botkey.mjs';
import {USDC} from '../usdc.mjs';
import {botBook,freshBot,refuseBot,swap,settleBot,BOT_LIMITS} from '../usdcbot.mjs';

const mint='A'.repeat(40)+'pump';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const pub=publicKey.export({format:'der',type:'spki'}).subarray(-32);
const key=loadBotKey(b58enc(Buffer.concat([privateKey.export({format:'der',type:'pkcs8'}).subarray(-32),pub])));
const tx=Buffer.concat([Buffer.from([1]),Buffer.alloc(64),Buffer.from([0x80,1,0,1,2]),pub,Buffer.alloc(32,7),Buffer.alloc(60,9)]).toString('base64');
const reply=(d,ok=true)=>({ok,json:async()=>d});
// A stand-in network: Jupiter order + execute, and the Solana node. `chain` is what the node says about the transaction.
const net=(o={})=>{
  const calls={order:0,execute:0,rpc:[]};
  const api=async(url,opt={})=>{
    if(url.includes('/order?')){calls.order++;const q=new URL(url).searchParams;
      return reply({inputMint:q.get('inputMint'),outputMint:q.get('outputMint'),taker:q.get('taker'),inAmount:q.get('amount'),outAmount:String(o.out??'2500000000'),
        slippageBps:o.slip??100,transaction:tx,requestId:'req-1',lastValidBlockHeight:'1000',router:'metis',...(o.order??{})});}
    if(url.includes('/execute')){calls.execute++;if(o.lose)throw Error('timeout');return reply({status:'Success'});}
    const body=JSON.parse(opt.body);calls.rpc.push(body.method);
    return reply({result:o.rpc?o.rpc(body.method):null});
  };
  return {api,calls};
};
const bal=(owner,m,ui,amount)=>({owner,mint:m,uiTokenAmount:{uiAmount:ui,amount:String(amount)}});
const chain=(usdcPre,usdcPost,qPre,qPost,err=null)=>({transaction:{message:{accountKeys:[key.address]}},meta:{err,fee:5000,
  preTokenBalances:[bal(key.address,USDC,usdcPre,usdcPre*1e6),bal(key.address,mint,qPre,qPre*1e6)],
  postTokenBalances:[bal(key.address,USDC,usdcPost,usdcPost*1e6),bal(key.address,mint,qPost,qPost*1e6)]}});
const ctx=(n,b,extra={})=>({key,jupKey:'k',api:n.api,save:()=>{},...extra});
const buy=(b,n,usd=1,extra={})=>swap(b,{side:'buy',mint,usd,reason:'rising momentum',...extra},ctx(n,b));

test('limits: kill switch, size, open position, daily spend and daily loss all refuse before anything is asked',async()=>{
  const n=net(),b=botBook();
  assert.equal(refuseBot(b,{side:'buy',mint,usd:1}),'');
  assert.match(refuseBot(b,{side:'buy',mint,usd:1.5}),/above the 1 USDC limit/);
  b.kill=true;assert.match(refuseBot(b,{side:'buy',mint,usd:1}),/kill switch/);
  assert.equal((await buy(b,n)).ok,false);assert.equal(n.calls.order,0,'Jupiter is never asked');
  b.kill=false;b.spent=4.5;assert.match(refuseBot(b,{side:'buy',mint,usd:1}),/daily limit/);
  b.spent=0;b.daily=-BOT_LIMITS.dailyLoss;assert.match(refuseBot(b,{side:'buy',mint,usd:1}),/daily loss/);
  b.daily=0;freshBot(b);b.halted=false;b.pos={mint,qty:1,cost:1,raw:'1000000'};assert.match(refuseBot(b,{side:'buy',mint,usd:1}),/one position/);
  assert.equal(refuseBot(b,{side:'sell',mint}),'','a sell is allowed with the kill switch on');
  b.kill=true;assert.equal(refuseBot(b,{side:'sell',mint}),'');
  assert.match(refuseBot(b,{side:'buy',mint:USDC,usd:1}),/not a coin/);
});
test('a buy is saved before it is sent, sent once, and a second buy is refused while it waits',async()=>{
  const n=net(),b=botBook();let savedBeforeSend=false;
  const api=async(u,o)=>{if(u.includes('/execute'))savedBeforeSend=!!b.pending?.signature;return n.api(u,o);};
  const r=await swap(b,{side:'buy',mint,usd:1,reason:'rising momentum'},{key,jupKey:'k',api,save:()=>{}});
  assert.ok(r.ok);assert.ok(savedBeforeSend,'pending (with its signature) exists before /execute');
  assert.equal(n.calls.execute,1);assert.match(b.pending.signature,/^[1-9A-HJ-NP-Za-km-z]{64,88}$/);
  const again=await buy(b,n);assert.equal(again.ok,false);assert.equal(n.calls.execute,1);
  assert.equal(b.spent,1);
});
test('a lost answer from execute keeps the order pending and never resends',async()=>{
  const n=net({lose:true}),b=botBook();
  const r=await buy(b,n);assert.ok(r.ok);assert.equal(b.pending.unsure,true);
  assert.equal((await buy(b,n)).ok,false);assert.equal(n.calls.execute,1);
});
test('a wrong Jupiter answer is never signed or sent',async()=>{
  for(const order of [{taker:'C'.repeat(44)},{slippageBps:500},{inAmount:'9999999'},{outputMint:'D'.repeat(44)},{transaction:'short'}]){
    const n=net({order}),b=botBook();const r=await buy(b,n);
    assert.equal(r.ok,false);assert.equal(n.calls.execute,0);assert.equal(b.pending,null);
  }
  const n=net({out:'1'}),b=botBook(); // a price far from the scan: decimals are not what we think
  const r=await buy(b,n,1,{q:{price:1e-6}});assert.equal(r.ok,false);assert.match(r.why,/does not match/);assert.equal(n.calls.execute,0);
});
test('settle: the chain receipt becomes an open position, then a sell closes it with profit and loss in the log',async()=>{
  const b=botBook();
  await buy(b,net());
  const rpc=t=>m=>m==='getTransaction'?t:null;
  assert.equal(await settleBot(b,key.address,net({rpc:m=>m==='getSignatureStatuses'?{value:[null]}:m==='getBlockHeight'?900:null}).api),'waiting');assert.ok(b.pending,'still waiting, nothing cleared');
  assert.equal(await settleBot(b,key.address,net({rpc:rpc(chain(10,9,0,2500))}).api),'filled');
  assert.equal(b.pending,null);assert.equal(b.pos.qty,2500);assert.equal(b.pos.cost,1);assert.equal(b.pos.raw,'2500000000');
  assert.equal(b.log[0].mode,'bot');assert.equal(b.log[0].side,'buy');assert.ok(b.log[0].signature);
  const n2=net({out:'1100000'});
  assert.ok((await swap(b,{side:'sell',mint,reason:'profit'},ctx(n2,b))).ok);
  assert.equal(await settleBot(b,key.address,net({rpc:rpc(chain(9,10.2,2500,0))}).api),'filled');
  assert.equal(b.pos,null);assert.equal(b.log[1].side,'sell');assert.equal(b.log[1].pnl,0.2);assert.equal(b.daily,0.2);
});
test('settle: a failed swap on chain clears the order and gives the daily budget back; a lost one clears only after its block window',async()=>{
  const b=botBook();await buy(b,net());
  assert.equal(await settleBot(b,key.address,net({rpc:m=>m==='getTransaction'?chain(10,10,0,0,{InstructionError:1}):null}).api),'failed');
  assert.equal(b.pending,null);assert.equal(b.spent,0);assert.equal(b.failed.length,1);
  await buy(b,net());
  const at=h=>net({rpc:m=>m==='getBlockHeight'?h:m==='getSignatureStatuses'?{value:[null]}:null}).api;
  assert.equal(await settleBot(b,key.address,at(1010)),'waiting');
  assert.equal(await settleBot(b,key.address,at(1031)),'not landed');assert.equal(b.pending,null);
});
test('a day rollover resets the daily numbers and lifts the daily-loss stop, but not the kill switch',()=>{
  const b=botBook();b.day='2000-01-01';b.daily=-1;b.halted=true;b.spent=3;b.kill=true;
  freshBot(b);assert.equal(b.daily,0);assert.equal(b.spent,0);assert.equal(b.halted,false);assert.equal(b.kill,true);
});
