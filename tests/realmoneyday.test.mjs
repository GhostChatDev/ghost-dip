// Real-money guards. No network, no real key, no real order: the chain and the prices here are stand-ins.
import test from 'node:test';
import assert from 'node:assert/strict';
import {installClock} from '../engine.mjs';
import {USDC} from '../usdc.mjs';
import {botBook,settleBot,refuseBot} from '../usdcbot.mjs';
import {booksBot} from '../books.mjs';

const ME='B'.repeat(44),COIN='A'.repeat(40)+'pump',NEXT='C'.repeat(40)+'pump',MIDNIGHT=Date.UTC(2026,11,21);
const bal=(mint,ui)=>({owner:ME,mint,uiTokenAmount:{uiAmount:ui,amount:String(Math.round(ui*1e6))}});
const receipt=got=>({transaction:{message:{accountKeys:[ME]}},meta:{err:null,fee:5000,
  preTokenBalances:[bal(USDC,5),bal(COIN,1000)],postTokenBalances:[bal(USDC,5+got),bal(COIN,0)]}});
// A bot book with a sale waiting for the chain. The question goes out at `asked`, the answer comes at `answered`.
async function settleSale({asked,answered,got,daily=0}){
  const clock=installClock(asked);
  try{
    const b=botBook(),sig='S'.repeat(80);b.daily=daily;b.spent=1;b.pos={mint:COIN,qty:1000,raw:'1000000000',cost:1,price:0.001,time:asked-60000};
    b.log=[{time:asked-60000,mode:'bot',side:'buy',mint:COIN,qty:1000,usdc:1,price:0.001,fee:0,reason:'x',signature:sig}];
    b.pending={at:asked-2000,side:'sell',mint:COIN,usd:null,reason:'stop',signature:sig,requestId:'r',lastValid:1000};
    const api=async()=>{clock.set(answered);return {ok:true,json:async()=>({result:receipt(got)})};};
    assert.equal(await settleBot(b,ME,api),'filled');assert.equal(b.pos,null);
    return {b,next:refuseBot(b,{side:'buy',mint:NEXT,usd:1}),books:booksBot(b,answered)};
  }finally{clock.restore();}
}
test('R1. the USDC bot: a loss confirmed across midnight UTC counts for the new day and stops new buys at the daily limit',async()=>{
  const {b,next,books}=await settleSale({asked:MIDNIGHT-1000,answered:MIDNIGHT+1000,got:0.4});
  assert.equal(b.day,'2026-12-21');assert.equal(b.daily,-0.6);assert.equal(b.halted,true);
  assert.match(next,/daily loss limit/);assert.deepEqual(books.problems,[]);
});
test('R2. yesterday\'s result is not carried into the new day by such a sale',async()=>{
  const {b,next}=await settleSale({asked:MIDNIGHT-1000,answered:MIDNIGHT+1000,got:0.9,daily:-0.45});
  assert.equal(b.daily,-0.1);assert.equal(b.halted,false);assert.equal(next,'');
});
test('R3. on one day nothing changed: before midnight and after it',async()=>{
  for(const at of [MIDNIGHT-60000,MIDNIGHT+60000]){
    const {b,next}=await settleSale({asked:at,answered:at+1000,got:0.8,daily:-0.35});
    assert.equal(b.daily,-0.55);assert.equal(b.halted,true);assert.match(next,/daily loss limit/);
  }
});
