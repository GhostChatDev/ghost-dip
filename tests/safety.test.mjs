import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../strategy.mjs';
import * as W from '../wallet.mjs';
import {desk,report} from '../desk.mjs';

const mint='A'.repeat(40)+'pump', owner='B'.repeat(44), sig='C'.repeat(88);
const SOL='So11111111111111111111111111111111111111112';
const ok=data=>({ok:true,json:async()=>data});
const env={TRADING_MODE:'live',PUMPPORTAL_API_KEY:'mock',WALLET_ADDRESS:owner};
const quote=(cap=36000,extra={})=>({mint,cap,price:cap/1e9,native:cap/1e9/150,buys:20,sells:5,change:12,volume:900,at:Date.now(),...extra});
// A fake Solana RPC and PumpPortal. Any call to PumpPortal is recorded, so a resend is visible.
function chain(handlers){
  const seen={rpc:[],trade:0};
  const api=async(url,opts)=>{
    if(url.includes('pumpportal')){seen.trade++;return ok({signature:sig});}
    const m=JSON.parse(opts.body).method;seen.rpc.push(m);
    if(!(m in handlers))throw Error('no handler '+m);
    return ok({result:handlers[m]()});
  };
  return {api,seen};
}
const held=(side='sell')=>{
  const b=S.book(0);b.owner=owner;b.entryDay=S.day();
  b.pos={mint,time:Date.now(),qty:500,cost:0.005005,price:1e-5};
  b.pending={time:Date.now(),side,mint,reason:'stop',usd:1e-5,native:1e-7,signature:sig};
  if(side==='buy')b.pos=null;
  return b;
};
const meta=(over)=>({err:null,fee:5000,preBalances:[0],postBalances:[0],preTokenBalances:[],postTokenBalances:[],...over});
const tx=m=>({transaction:{message:{accountKeys:[owner]}},meta:m});

test('1a. a sell that failed on chain clears pending, keeps the position, and is not resent',async()=>{
  const b=held('sell');
  const {api,seen}=chain({getTransaction:()=>tx(meta({err:{InstructionError:[0,'Custom']}}))});
  assert.equal(await W.settle(b,env,api),false);
  assert.equal(b.pending,null);
  assert.equal(b.pos.qty,500);
  assert.equal(b.failed.length,1);
  assert.equal(seen.trade,0);
});

test('1b. unknown result stays pending until the blockhash is provably expired',async()=>{
  const b=held('sell');let height=1000,status=null;
  const {api,seen}=chain({getTransaction:()=>null,getSignatureStatuses:()=>({value:[status]}),getBlockHeight:()=>height});
  await W.settle(b,env,api);assert.ok(b.pending,'first look only records the height');
  height=1100;await W.settle(b,env,api);assert.ok(b.pending,'not expired yet');
  height=5000;status={confirmationStatus:'confirmed'};
  await W.settle(b,env,api);assert.ok(b.pending,'the cluster has seen it: never clear');
  status=null;height=1000+151;await W.settle(b,env,api);assert.ok(b.pending,'margin not passed');
  height=1000+200;await W.settle(b,env,api);
  assert.equal(b.pending,null);assert.equal(b.pos.qty,500);assert.equal(b.failed[0].why,'not landed');
  assert.equal(seen.trade,0);
});

test('1c. a buy that did not land clears pending, opens no position, keeps the daily buy lock',async()=>{
  const b=held('buy');let height=10;
  const {api}=chain({getTransaction:()=>null,getSignatureStatuses:()=>({value:[null]}),getBlockHeight:()=>height});
  await W.settle(b,env,api);height=500;await W.settle(b,env,api);
  assert.equal(b.pending,null);assert.equal(b.pos,null);assert.equal(b.entryDay,S.day());
});

const buyTx=(trade)=>tx(meta({preBalances:[100000000],postBalances:[100000000-trade-2039280-5000],
  postTokenBalances:[{mint,owner,uiTokenAmount:{uiAmount:500}}]}));

test('2a. a normal 0.005 SOL buy with 0.00204 SOL token account rent does not halt',async()=>{
  const b=S.book(0);b.owner=owner;b.pending={time:Date.now(),side:'buy',mint,usd:1e-5,native:1e-7,signature:sig};
  const {api}=chain({getTransaction:()=>buyTx(5000000)});
  await W.settle(b,env,api);
  assert.ok(!b.halted);
  assert.ok(Math.abs(b.pos.cost-0.005005)<1e-9,'cost is the trade only: '+b.pos.cost);
  assert.ok(Math.abs(b.log[0].rent-0.00203928)<1e-9);
  assert.ok(Math.abs(b.rent-0.00203928)<1e-9);
});

test('2b. a trade that really costs more than 0.006 SOL still halts',async()=>{
  const b=S.book(0);b.owner=owner;b.pending={time:Date.now(),side:'buy',mint,usd:1e-5,native:1e-7,signature:sig};
  const {api}=chain({getTransaction:()=>buyTx(6500000)});
  await W.settle(b,env,api);assert.equal(b.halted,true);
});

test('2c. a sell that closes the token account returns rent apart from trade proceeds',async()=>{
  const b=held('sell');b.rent=0.00203928;
  const t=tx(meta({preBalances:[90000000],postBalances:[90000000-5000+5500000+2039280],
    preTokenBalances:[{mint,owner,uiTokenAmount:{uiAmount:500}}],postTokenBalances:[]}));
  const {api}=chain({getTransaction:()=>t});
  await W.settle(b,env,api);
  assert.ok(Math.abs(b.daily-(0.005495-0.005005))<1e-9,'daily '+b.daily);
  assert.ok(Math.abs(b.rent)<1e-9);assert.equal(b.pos,null);
});

const row=(dexId,extra={})=>({chainId:'solana',dexId,baseToken:{address:mint},quoteToken:{address:SOL},
  marketCap:40000,priceUsd:'0.00004',priceNative:'0.0000003',...extra});

test('3a. a held coin that moved to PumpSwap still gets a quote; a new candidate does not',async()=>{
  const api=async()=>ok([row('pumpfun',{liquidity:{usd:10}}),row('pumpswap',{liquidity:{usd:50000}})]);
  const heldRows=await S.scan([mint],api,true);
  assert.equal(heldRows.length,1);assert.equal(heldRows[0].dex,'pumpswap');
  const swapOnly=async()=>ok([row('pumpswap',{liquidity:{usd:50000}})]);
  assert.equal((await S.scan([mint],swapOnly)).length,0,'a new candidate must still be on pumpfun');
});

test('3b. migrated coin is sold at the market cap exit; no price shows a stuck alert',async()=>{
  const b=S.book(55);
  b.pos={mint,time:Date.now(),qty:1000,cost:5,price:1e-5};
  const out=await S.step(b,[],async()=>true,async()=>null,()=>true);
  assert.match(out,/^STUCK POSITION/);assert.equal(b.stuck.mint,mint);assert.ok(b.pos);
  const sold=await S.step(b,[quote(40000,{dex:'pumpswap'})],async()=>true,async()=>null,()=>true);
  assert.match(sold,/Sell/);assert.equal(b.pos,null);assert.equal(b.stuck??null,null);
});

test('4a. a failed getBalance blocks buys only',async()=>{
  const b=S.book(0);
  const f=await W.funds(b,env,async()=>{throw Error('down')});
  assert.equal(f.canBuy,false);assert.equal(f.balance,null);
  const good=await W.funds(b,env,async()=>ok({result:{value:50000000}}));
  assert.equal(good.canBuy,true);assert.equal(good.balance,0.05);
});

test('4b. with buys blocked a held position is still sold and no review is requested',async()=>{
  const b=S.book(0);b.pos={mint,time:Date.now(),qty:1000,cost:0.005,price:1e-5};
  const sides=[];let asked=0;
  const order=async(q,side)=>{sides.push(side)};
  const approve=async()=>{asked++;return true};
  await S.step(b,[quote(36000)],approve,async()=>quote(),()=>true,order,false);
  assert.deepEqual(sides,['sell']);
  const flat=S.book(55);
  const out=await S.step(flat,[quote(10000)],approve,async()=>quote(10000),()=>true,null,false);
  assert.equal(asked,0);assert.match(out,/Buys blocked/);
});

test('5a. an AI timeout turns AI off but rules-only entries and exits carry on',async()=>{
  const ai={spent:0,pending:null,log:[]};let calls=0;
  const gate=S.gate(ai,'key',()=>{},()=>true,async()=>{calls++;throw Error('timeout')});
  assert.equal(await gate(quote(10000)),false,'this entry is skipped');
  assert.equal(ai.off,true);assert.ok(ai.pending,'unknown charge is kept for review');
  assert.equal(await gate(quote(10000)),true,'rules-only from now on');
  assert.equal(calls,1);
  const b=S.book(0);b.pos={mint,time:Date.now(),qty:1000,cost:0.005,price:1e-5};
  const sides=[];
  await S.step(b,[quote(36000)],gate,async()=>quote(),()=>true,async(q,s)=>{sides.push(s)});
  assert.deepEqual(sides,['sell']);
});

test('5b. clearAi lifts the unknown charge, reserves a worst-case cost and keeps AI off',()=>{
  const ai={spent:0.02,pending:{at:1,mint},log:[],off:true};
  assert.equal(S.clearAi({spent:0,log:[]}),false,'nothing to clear');
  assert.equal(S.clearAi(ai),true);
  assert.equal(ai.pending,null);assert.ok(Math.abs(ai.spent-0.03)<1e-12);assert.equal(ai.off,true);
});

function paperLog(rounds,sellPrice){
  const b=S.book(55);
  for(let i=0;i<rounds;i++){
    b.log.push({time:i,mode:'paper',side:'buy',mint,qty:1,price:1,fee:0.1,reason:'x'});
    b.log.push({time:i,mode:'paper',side:'sell',mint,qty:1,price:sellPrice,fee:0.1,reason:'x'});
  }
  return b;
}
test('8. live stays locked unless 200 paper closes are net profitable after fees and AI cost',()=>{
  const win=S.liveGate(paperLog(200,1.21),0);
  assert.equal(win.ok,true);assert.equal(win.closes,200);assert.ok(Math.abs(win.net-2)<1e-9);
  assert.equal(S.liveGate(paperLog(199,1.21),0).ok,false);
  const loss=S.liveGate(paperLog(200,1.19),0);
  assert.equal(loss.ok,false);assert.match(loss.reason,/net/i);
  assert.equal(S.liveGate(paperLog(200,1.21),3).ok,false,'AI spend counts');
});

test('10. a sell goes to the market the coin trades on: pump-amm after migration, pump before',async()=>{
  const pools=[];
  const api=async(url,opts)=>{pools.push(JSON.parse(opts.body).pool);return ok({signature:sig});};
  for(const [dex,want] of [['pumpswap','pump-amm'],['pumpfun','pump']]){
    const b=S.book(0);b.owner=owner;
    b.pos={mint,time:Date.now(),qty:500,cost:0.005,price:1e-5};
    await W.send(b,quote(40000,{dex}),'sell','market cap',env,()=>true,()=>{},api);
    assert.equal(pools.at(-1),want,dex);
  }
});

test('10b. a buy always targets the launch market',async()=>{
  let pool;const b=S.book(0);
  await W.send(b,quote(10000,{dex:'pumpfun'}),'buy','signal',env,()=>true,()=>{},async(u,o)=>{pool=JSON.parse(o.body).pool;return ok({signature:sig});});
  assert.equal(pool,'pump');
});

test('8b. liveGate: empty log is locked; sells with no buy are not closes or profit',()=>{
  const sell=i=>({time:i,mode:'paper',side:'sell',mint,qty:1,price:10,fee:0.1,reason:'x'});
  assert.deepEqual([S.liveGate(S.book(55),0).ok,S.liveGate(S.book(55),0).closes],[false,0]);
  const b=S.book(55);for(let i=0;i<200;i++)b.log.push(sell(i));
  const g=S.liveGate(b,0);assert.equal(g.ok,false);assert.equal(g.closes,0);assert.equal(g.net,0);
  const c=S.book(55);c.log.push({time:0,mode:'paper',side:'buy',mint,qty:1,price:1,fee:0.1,reason:'x'},sell(1),sell(2));
  assert.equal(S.liveGate(c,0).closes,1,'one buy closes once');
});

test('9. DEX Screener quotes say the price age is unknown, on the quote, report and page',async()=>{
  const rows=await S.scan([],async url=>ok(url.includes('profiles')?[{chainId:'solana',tokenAddress:mint}]:[row('pumpfun',{marketCap:10000,txns:{m5:{buys:20,sells:5}},priceChange:{m5:12},volume:{m5:900}})]));
  assert.equal(rows[0].priceAge,'unknown');
  const r=report(S.book(55),rows);
  assert.equal(r.scan[0].priceAge,'unknown');assert.ok(Number.isFinite(r.scan[0].fetchedAt));
  const {server,url}=await desk(0,()=>({}),()=>{});
  try{
    const html=await (await fetch(new URL(url).origin+'/')).text();
    assert.match(html,/price age unknown/);assert.doesNotMatch(html,/fresh/i);
  }finally{server.close();}
});
