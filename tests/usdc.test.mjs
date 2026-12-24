import test from 'node:test';
import assert from 'node:assert/strict';
import {USDC,LIMITS,refuse,checkOrder,prepare,receipt} from '../usdc.mjs';

const owner='A'.repeat(44),mint='B'.repeat(44),key='k';
const ok={owner,mint,usd:1,spentToday:0,open:0};
const order={inputMint:USDC,outputMint:mint,taker:owner,inAmount:'1000000',outAmount:'2500000',slippageBps:100,transaction:'x'.repeat(200),requestId:'r1',expireAt:new Date(Date.now()+60000).toISOString()};
const api=o=>async()=>({ok:true,json:async()=>o});

test('USDC is the real Solana USDC mint and limits are small',()=>{
  assert.equal(USDC,'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
  assert.deepEqual(LIMITS,{perTrade:1,perDay:5,slippageBps:100});
});

test('an order is refused outside the limits',()=>{
  assert.equal(refuse(ok),'');
  assert.match(refuse({...ok,usd:1.01}),/limit a trade/);
  assert.match(refuse({...ok,spentToday:4.5}),/daily limit/);
  assert.match(refuse({...ok,open:1}),/one USDC order/);
  assert.match(refuse({...ok,mint:USDC}),/not a coin/);
  assert.match(refuse({...ok,mint:'short'}),/not a coin/);
  assert.match(refuse({...ok,owner:''}),/no owner wallet/);
  assert.match(refuse({...ok,usd:0}),/above 0/);
});

test('a Jupiter answer that is not our swap is never ready to sign',()=>{
  assert.equal(checkOrder(order,{owner,mint,usd:1}),'');
  assert.match(checkOrder({...order,inputMint:mint,outputMint:USDC},{owner,mint,usd:1}),/wrong pair/);
  assert.match(checkOrder({...order,taker:'C'.repeat(44)},{owner,mint,usd:1}),/wrong wallet/);
  assert.match(checkOrder({...order,inAmount:'2000000'},{owner,mint,usd:1}),/wrong amount/);
  assert.match(checkOrder({...order,slippageBps:500},{owner,mint,usd:1}),/slippage too high/);
  assert.match(checkOrder({...order,transaction:''},{owner,mint,usd:1}),/no transaction/);
  assert.match(checkOrder({...order,expireAt:new Date(Date.now()-1000).toISOString()},{owner,mint,usd:1}),/expired/);
  assert.match(checkOrder({error:'no route'},{owner,mint,usd:1}),/refused/);
});

test('prepare asks Jupiter for USDC -> coin with the limits, and reports every failure',async()=>{
  let asked=null;
  const a=async(url,o)=>{if(String(url).includes('solana.com'))return {ok:true,json:async()=>({result:{value:{decimals:6}}})};asked=[url,o];return {ok:true,json:async()=>order};};
  const r=await prepare(ok,key,a);
  assert.ok(r.ok);assert.equal(r.order.usdc,1);assert.equal(r.order.tokens,2.5);assert.equal(r.order.transaction,order.transaction);
  assert.ok(asked[0].startsWith('https://api.jup.ag/swap/v2/order?'));
  assert.ok(asked[0].includes('inputMint='+USDC)&&asked[0].includes('outputMint='+mint)&&asked[0].includes('amount=1000000')&&asked[0].includes('taker='+owner));
  assert.equal(asked[1].headers['x-api-key'],key);
  assert.match((await prepare(ok,'',a)).why,/JUPITER_API_KEY/);
  assert.match((await prepare({...ok,usd:9},key,a)).why,/limit a trade/);
  assert.match((await prepare(ok,key,api({...order,outputMint:USDC}))).why,/wrong pair/);
  assert.match((await prepare(ok,key,async()=>{throw Error('down');})).why,/unavailable/);
  assert.equal(await prepare(ok,key,async()=>({ok:false})).then(r=>r.ok),false);
});

test('a receipt exists only when the chain shows this owner paying USDC for this coin',()=>{
  const bal=(owner,mint,ui)=>({owner,mint,uiTokenAmount:{uiAmount:ui}});
  const tx={meta:{err:null,fee:5000,preTokenBalances:[bal(owner,USDC,10),bal(owner,mint,0)],postTokenBalances:[bal(owner,USDC,9),bal(owner,mint,2500)]},
    transaction:{message:{accountKeys:[owner,'C'.repeat(44)]}}};
  assert.deepEqual(receipt(tx,{owner,mint}),{usdc:1,qty:2500,feeLamports:5000});
  assert.equal(receipt({...tx,meta:{...tx.meta,err:'X'}},{owner,mint}),null,'a failed transaction is not a receipt');
  assert.equal(receipt(tx,{owner:'C'.repeat(44),mint}),null,'another wallet');
  assert.equal(receipt({meta:tx.meta,transaction:{message:{accountKeys:['C'.repeat(44)]}}},{owner,mint}),null,'not a signer');
  assert.equal(receipt({meta:{err:null,preTokenBalances:[bal(owner,USDC,10)],postTokenBalances:[bal(owner,USDC,10)]},transaction:{message:{accountKeys:[owner]}}},{owner,mint}),null,'no coin received');
});
