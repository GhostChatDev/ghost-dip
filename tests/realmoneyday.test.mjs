// Two real-money guards. No network, no real key, no real order: the chain, the prices and the terminal here are stand-ins.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {installClock} from '../engine.mjs';
import {USDC} from '../usdc.mjs';
import {botBook,freshBot,settleBot,refuseBot} from '../usdcbot.mjs';
import {fresh,confirm,start} from '../usdcdesk.mjs';
import {booksBot} from '../books.mjs';
import {book} from '../strategy.mjs';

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

// A real buy sent before midnight. `ends` says what the chain answers after midnight.
async function buyOverMidnight(ends){
  const clock=installClock(MIDNIGHT-3000);
  try{
    const b=botBook();b.spent=4;b.pending={at:MIDNIGHT-3000,side:'buy',mint:COIN,usd:1,reason:'x',signature:'S'.repeat(80),requestId:'r',lastValid:1000};
    clock.set(MIDNIGHT+2000);freshBot(b);
    const waiting={spent:b.spent,books:booksBot(b,MIDNIGHT+2000).problems};
    const tx={transaction:{message:{accountKeys:[ME]}},meta:{err:ends==='failed'?{InstructionError:1}:null,fee:5000,preTokenBalances:[bal(USDC,5),bal(COIN,0)],postTokenBalances:[bal(USDC,4),bal(COIN,1000)]}};
    assert.equal(await settleBot(b,ME,async()=>({ok:true,json:async()=>({result:tx})})),ends);
    return {b,waiting,books:booksBot(b,MIDNIGHT+2000).problems};
  }finally{clock.restore();}
}
test('R7. the USDC bot: a buy still waiting at midnight counts toward the new day\'s spending limit, and the books add up',async()=>{
  const {b,waiting,books}=await buyOverMidnight('filled');
  assert.deepEqual(waiting,{spent:1,books:[]},'only the waiting order, not the 4 USDC of yesterday');
  assert.equal(b.spent,1);assert.deepEqual(books,[]);
});
test('R8. if that waiting buy fails, the new day gets its budget back',async()=>{
  const {b}=await buyOverMidnight('failed');assert.equal(b.spent,0);assert.equal(b.pending,null);
});
test('R9. a USDC buy you sign on the desk: confirmed across midnight, it counts for the new day',async()=>{
  const clock=installClock(MIDNIGHT-1000);
  try{
    const u=fresh(null);u.spent=4;u.open={owner:ME,mint:COIN,usd:1,requestId:'r',at:MIDNIGHT-60000,signature:'S'.repeat(80)};
    const tx={blockTime:1,meta:{err:null,fee:5000,preTokenBalances:[bal(USDC,5),bal(COIN,0)],postTokenBalances:[bal(USDC,4),bal(COIN,1000)]},transaction:{message:{accountKeys:[ME]}}};
    const r=await confirm(u,async()=>{clock.set(MIDNIGHT+1000);return {ok:true,json:async()=>({result:tx})};});
    assert.equal(r.state,'done');assert.equal(u.day,'2026-12-21');assert.equal(u.spent,1);assert.equal(u.open,null);
    fresh(u);assert.equal(u.spent,1,'not wiped at the next look');
    u.spent=4.5;assert.match((await start(u,{owner:ME,mint:NEXT,usd:1},'k',async()=>{throw Error('never asked');})).why,/daily limit/);
  }finally{clock.restore();}
});

// The real worker in its terminal, with a pretend terminal and no network. The sentence that arms real money is never typed.
async function typeLive(total,spent=0){
  const dir=fs.mkdtempSync(join(tmpdir(),'ghost-gate-')),T=Date.now()-864e5;
  const paper={...book(55.4),log:Array.from({length:400},(_,i)=>i%2 // 200 closes, each +$0.002 after both fees
    ?{time:T+i*1000,mode:'paper',side:'sell',mint:COIN,qty:1000,price:0.005202,fee:0.1,reason:'x'}
    :{time:T+i*1000,mode:'paper',side:'buy',mint:COIN,qty:1000,price:0.005,fee:0.1,reason:'x'})};
  fs.writeFileSync(join(dir,'state.json'),JSON.stringify({paper,live:book(0),ai:{spent,day:new Date().toISOString().slice(0,10),total,pending:null,log:[]}}));
  const pre=join(dir,'pre.mjs');
  fs.writeFileSync(pre,"globalThis.fetch=async()=>{throw Error('no network in this test');};globalThis.WebSocket=undefined;process.stdin.isTTY=true;");
  const p=spawn(process.execPath,['--import',pre,'runner.mjs'],{cwd:join(import.meta.dirname,'..'),
    env:{PATH:process.env.PATH,GHOST_DATA_DIR:dir,GHOST_FEED:'off',GHOST_RECORD:'off',TRADING_MODE:'live',PUMPPORTAL_API_KEY:'mock',WALLET_ADDRESS:ME}});
  let out='',sent=false;
  try{
    return await new Promise((ok,no)=>{
      const on=d=>{out+=d;
        if(!sent&&/Type start to scan/.test(out)){sent=true;out='';p.stdin.write('live\n');}
        else if(sent&&/Live locked: .*\.|type exactly/.test(out))ok(out);};
      p.stdout.on('data',on);p.stderr.on('data',on);p.on('exit',()=>no(Error('stopped: '+out)));setTimeout(()=>no(Error('no answer: '+out)),15000).unref();
    });
  }finally{p.removeAllListeners('exit');p.kill();fs.rmSync(dir,{recursive:true,force:true});}
}
test('R4. typing "live" counts the whole AI cost, not only today\'s: a paper book that lost money stays locked',async()=>{
  const said=await typeLive(3); // +$0.40 after fees, $3.00 of AI in all, $0 today
  assert.match(said,/Live locked: Paper net after fees and AI cost is \$-2\.60/);assert.doesNotMatch(said,/type exactly/);
});
test('R5. the same book with $0.10 of AI in all still reaches the risk question, and nothing is armed by that',async()=>{
  const said=await typeLive(0.1);
  assert.match(said,/type exactly: \[x\] I read the risks/);assert.doesNotMatch(said,/Armed/);
});
test('R6. an old saved state whose all-time cost is lower than today\'s: the higher one counts, so the lock is never looser than before',async()=>{
  assert.match(await typeLive(0.1,3),/Live locked: Paper net after fees and AI cost is \$-2\.60/);
});
