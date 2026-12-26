// The owner's choice (2026-12-25): 10 SOL of practice money, 1 SOL a trade, 2 trades open at once. 1 SOL was $61 that day. Paper only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as S from '../strategy.mjs';
import {WIDE,SOL_USD,PRACTICE_USD} from '../bigrules.mjs';
import {paperMoney} from '../portfolio.mjs';
import {scanPaper} from '../engine.mjs';
import {heldOf} from '../held.mjs';
import {b58encode} from '../pumplogs.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),id=n=>b58encode(Buffer.alloc(32,n)),[A,B,C]=[1,2,3].map(id);
const row=(mint,price)=>({mint,name:'T',cap:price*1e9,price,native:price/100,at:Date.now(),priceAt:Date.now(),source:'feed',buys:30,sells:5,change:20,volume:4000});
const market=px=>({px,quotes(){return Object.entries(this.px).map(([m,p])=>row(m,p));},quote(m){return this.px[m]?row(m,this.px[m]):null;},coins:()=>[],safetyOf:()=>({known:true,buyers30:20,topShare:.1}),status:()=>({up:true,solUsd:SOL_USD})});
const sale=(b,net,t)=>b.log.push({mode:'paper',side:'buy',mint:C,time:t,price:1,qty:61,fee:0},{mode:'paper',side:'sell',mint:C,time:t+1,price:1+net/61,qty:61,fee:0,reason:'x'});

test('S1. the sizes: 10 SOL of practice money, 1 SOL a trade, 2 at once, stop after losing 1 SOL a day; real money is as before',()=>{
  assert.deepEqual([SOL_USD,PRACTICE_USD,WIDE.stake,WIDE.stakePct,WIDE.hold,WIDE.dayLossUsd,WIDE.dayGainUsd],[61,610,61,1,2,61,1220]);
  assert.deepEqual([S.RULES.stake,S.RULES.stakePct,S.RULES.hold,S.PAPER.hold],[5,.1,1,3]);assert.equal(S.RULES.dayGainUsd,undefined);
});
test('S2. each buy takes $61, the third coin waits, and after a loss it still buys 1 SOL',async()=>{
  const f=market({[A]:9e-5,[B]:9.1e-5,[C]:9.2e-5}),b=S.book(610),go=()=>scanPaper({b,feed:f,feedUp:true,rules:{...WIDE,capMin:0,capMax:1e12}});
  for(let i=0;i<6;i++){await go();for(const m of [A,B,C])f.px[m]*=1.01;}
  assert.equal(heldOf(b).length,2);assert.deepEqual(heldOf(b).map(p=>p.cost),[61,61]);
  assert.equal(S.stakeUsd({cash:540},WIDE),61);assert.equal(S.stakeUsd({cash:30},WIDE),30);
});
test('S3. a copy of the account pays what the account paid',()=>{
  const pos={mint:A,price:1,qty:60,cost:61,time:1},b=S.book(610);assert.equal(S.copyBuy(b,pos,WIDE.dayLossUsd,WIDE),true);assert.equal(b.pos.cost,61);
  const small=S.book(100);S.copyBuy(small,{...pos,cost:5},2);assert.equal(small.pos.cost,5);const low=S.book(30);S.copyBuy(low,pos,2);assert.equal(low.pos.cost,30,'no more than it has');
});
test('S4. the $100 account is topped up to $610 once: what it won or lost stays, and the money paid in is not profit',()=>{
  const s={paper:S.book(100),history:[{t:1,cash:100,pos:0,total:100}],ai:{log:[]}};sale(s.paper,-2.2,1000);s.paper.cash=97.8;
  assert.equal(paperMoney(s,PRACTICE_USD,100),true);assert.equal(Number(s.paper.cash.toFixed(6)),607.8);assert.equal(s.history[0].total,610);
  assert.equal(paperMoney(s,PRACTICE_USD,100),false);assert.equal(paperMoney(s,PRACTICE_USD,55),false);
});
test('S5. a good day does not stop the buying at $200, and a loss of 1 SOL does stop it',async()=>{
  const f=market({[A]:9e-5}),run=async daily=>{const b=S.book(610);b.daily=daily;let r;for(let i=0;i<3;i++){r=await scanPaper({b,feed:f,feedUp:true,rules:{...WIDE,capMin:0,capMax:1e12}});f.px[A]*=1.01;}return {r,held:heldOf(b).length};};
  assert.equal((await run(300)).held,1);assert.equal((await run(-60)).held,1);assert.equal((await run(-61)).held,0);assert.equal((await run(1220)).held,0);
});
test('S6. the worker asks Jupiter for offers of the size it trades, so the price of a big sale is in the numbers',()=>{
  const r=src('runner.mjs');assert.match(r,/\(q,sizeUsd\(rulesNow\(state\),q\.cap\)\),bid:q=>jupBid\(\{mint:q\.mint,price:q\.price,usd:heldUsd\(q\),/);assert.match(r,/const heldUsd=q=>\{const p=heldOf\(state\.paper\)\.find\(x=>x\.mint===q\.mint\);return p\?p\.qty\*q\.price:sizeUsd\(rulesNow\(state\),q\.cap\);\};/);
});
test('S7. the page and the notes take the sizes from the rules',()=>{
  assert.doesNotMatch(src('deskpage.mjs'),/At most 3 coins|losing \$10|lost \$10/);assert.match(src('deskpage.mjs'),/wd\.rules\.hold/);
  assert.match(src('RENDER.md'),/1 SOL \(\$61\) a trade/);assert.doesNotMatch(src('RENDER.md'),/3 coins at most|losing \$10/);
});
test('S8. the real hosted worker: a saved $100 account shows $610 after the start, and a restart adds nothing more',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'gd-sol-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));writeFileSync(join(dir,'state.json'),JSON.stringify({paper:S.book(100),live:S.book(0),ai:{spent:0,pending:null,log:[]}}));
  const KEY='test-admin-key-0123456789abcdef'; // made up
  for(let i=0;i<2;i++){
    const child=spawn(process.execPath,['--import','data:text/javascript,globalThis.fetch=async()=>{throw Error("no network in this test")}','runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_LOCK_FILE:join(dir,'lock'),GHOST_DATA_DIR:dir,GHOST_ADMIN_KEY:KEY,PORT:'0',TRADING_MODE:'paper'}});
    t.after(()=>child.kill('SIGKILL'));let out='';const port=await new Promise((ok,no)=>{const x=setTimeout(()=>no(Error(out)),10000);child.stdout.on('data',d=>{out+=d;const m=/Hosted desk on port (\d+)/.exec(out);if(m){clearTimeout(x);ok(m[1]);}});});
    const s=await (await fetch('http://127.0.0.1:'+port+'/status',{method:'POST',headers:{authorization:'Bearer '+KEY}})).json();assert.equal(s.cash,610);assert.equal(s.start,610);assert.equal(s.realized,0);
    await new Promise(r=>{child.on('exit',r);child.kill('SIGTERM');});
  }
});
