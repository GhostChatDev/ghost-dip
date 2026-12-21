import test from 'node:test';
import assert from 'node:assert/strict';
import {book, step, review, scan, eligible} from '../strategy.mjs';
import {send, settle} from '../wallet.mjs';

const mint='A'.repeat(40)+'pump', owner='B'.repeat(44);
const quote=(cap=10000)=>({mint, cap, price:cap/1e9, buys:20,sells:5,change:12,volume:900,at:Date.now()});
const ok=data=>({ok:true,json:async()=>data});
const cycle=(b,q,approve=async()=>true)=>step(b,[q],approve,async()=>q,()=>true);

test('scan parses SOL pump pairs, rejects other venues and invalid inputs',async()=>{
  const row={chainId:'solana',dexId:'pumpfun',baseToken:{address:mint},quoteToken:{address:'So11111111111111111111111111111111111111112'},marketCap:10000,priceUsd:'0.00001',txns:{m5:{buys:20,sells:5}},priceChange:{m5:12},volume:{m5:900}};
  const rows=await scan([],async url=>ok(url.includes('profiles')?[{chainId:'solana',tokenAddress:mint}]:[row,{...row,dexId:'other'}]));
  assert.equal(rows.length,1); assert.ok(eligible(rows[0]));
  for(const bad of [{cap:7999},{cap:15001},{price:NaN},{at:0},{buys:2},{volume:null}]) assert.ok(!eligible({...quote(),...bad}));
});
test('research twice, buy, then exit after costs; no immediate re-entry',async()=>{
  const b=book(55); await cycle(b,quote()); assert.equal(b.pos,null);
  await cycle(b,quote(10500)); assert.equal(b.cash,50); assert.ok(b.pos.qty<5/0.0000105);
  await cycle(b,quote(35000)); assert.ok(b.cash>55 && b.cash<50+5*35/10.5);
  assert.equal(b.pos,null); assert.equal(b.log.length,2); assert.ok(b.log.every(x=>x.fee>0));
  await cycle(b,quote()); await cycle(b,quote(11000)); assert.equal(b.pos,null);
});
test('daily limits, target, veto, changed price and kill prevent entry',async()=>{
  for(const patch of [{daily:-2},{daily:200},{cash:10000}]){
    const b=Object.assign(book(55),patch);await cycle(b,quote());await cycle(b,quote(11000));assert.equal(b.pos,null);
  }
  const b=book(55); await cycle(b,quote()); await cycle(b,quote(11000),async()=>false);
  await step(b,[quote(12000)],async()=>true,async()=>quote(16000),()=>true);
  await step(b,[quote(13000)],async()=>true,async()=>quote(13000),()=>false);
  assert.equal(b.pos,null);
});
test('review bills actual response, prevents next call and locks unknown bills',async()=>{
  let calls=0; const ai={spent:0,log:[]};
  const mock=async()=>{calls++;return ok({usage:{cost:0.095,prompt_tokens:30,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:'PASS'}}]})};
  assert.ok(await review(ai,quote(),'mock',()=>{},mock)); assert.equal(ai.spent,0.095);
  assert.equal(await review(ai,quote(),'mock',()=>{},mock),false);assert.equal(calls,1);
  const lost={spent:0,log:[]}; await assert.rejects(review(lost,quote(),'mock',()=>{},async()=>ok({})));
  assert.equal(await review(lost,quote(),'mock',()=>{},mock),false);assert.equal(calls,1);
});
test('live gates, durable pending intent, no duplicate submission, finalized fill',async()=>{
  const b=book(0), env={TRADING_MODE:'live',PUMPPORTAL_API_KEY:'mock',WALLET_ADDRESS:owner};
  let calls=0,saved=false;const api=async()=>{assert.ok(saved);calls++;return ok({signature:'C'.repeat(88)})};
  const buy=(enabled=true)=>send(b,quote(),'buy','signal',env,()=>enabled,()=>{saved=!!b.pending},api);
  await assert.rejects(buy(false));env.TRADING_MODE='paper';await assert.rejects(buy());env.TRADING_MODE='live';
  b.daily=-0.006;await assert.rejects(buy());b.daily=0;
  await buy();await assert.rejects(buy());assert.equal(calls,1);
  const tx={transaction:{message:{accountKeys:[owner]}},meta:{err:null,fee:5000,preBalances:[100000000],postBalances:[94995000],preTokenBalances:[],postTokenBalances:[{mint,owner,uiTokenAmount:{uiAmount:500}}]}};
  await settle(b,env,async()=>ok({result:tx}));assert.equal(b.pos.qty,500);assert.equal(b.pending,null);
  await assert.rejects(buy()); assert.equal(calls,1);
});
