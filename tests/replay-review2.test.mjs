// Third review of upgrade 1: scan timing, the held coin's DEX row, a crash while holding, and zero or failing orders.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {createRecorder,iterEvents} from '../record.mjs';
import {createFeed} from '../feed.mjs';
import {tapFeed,installClock,scanPaper,bootMarker,exitFromTrade,replayRun,loadRules,formatReplay} from '../engine.mjs';
import {book} from '../strategy.mjs';

const mint='A'.repeat(40)+'pump',W='ABCDEFGHJKLMNPQRSTUV',T0=Date.UTC(2026,11,19,10,0,0);
const logOf=b=>b.log.map(f=>[f.time,f.side,f.qty,f.price,f.fee,f.reason]);
const dexRow=(cap,price)=>({mint,cap,price,native:price/100,at:Date.now(),fetchedAt:Date.now(),priceAge:'unknown',dex:'pumpfun',buys:20,sells:2,change:5,volume:900,liq:0});

// Live pretend run. Trades stop after trade `lastTrade`; then only DEX Screener rows come in (the held coin jumps past $35k there).
async function run({lastTrade=15,dexJumpAt=22,slowReview=0,crashAt=null}={}){
  const dir=fs.mkdtempSync(join(os.tmpdir(),'ghost-r3-'));
  const clock=installClock(T0);
  try{
    const rec=createRecorder({dir,now:()=>Date.now()}),feed=createFeed(),b=book(55);
    tapFeed(feed,(t,d)=>rec.record(t,d));feed.setSolUsd(100);
    let running=true;rec.record('run',{running:true});
    for(let i=0;i<26;i++){
      clock.set(T0+i*1000);
      if(i===crashAt){running=false;bootMarker(rec);} // a crash records no Stop; the next start records "stopped"
      if(i<=lastTrade){
        const price=1e-7*(1+0.004*i)*(i>=lastTrade&&crashAt?1:1);
        if(feed.ingest({sig:'sig'+i+'x'.repeat(40),mint,wallet:'W'.repeat(43)+W[i%20],side:'buy',sol:1,tokens:1/price,price,time:Date.now()})&&running)
          await exitFromTrade(b,feed,mint,()=>running);
      }else if(crashAt!==null&&i>crashAt){ // trades go on while the bot is stopped, and one would hit the cap exit
        feed.ingest({sig:'sig'+i+'x'.repeat(40),mint,wallet:'W'.repeat(43)+W[i%20],side:'buy',sol:1,tokens:1/4e-7,price:4e-7,time:Date.now()});
      }
      clock.set(T0+i*1000+500);
      const dex=i>=dexJumpAt&&crashAt===null?[dexRow(40000,4e-5)]:[];
      if(running){
        const approve=async()=>{if(slowReview){clock.set(Date.now()+slowReview);}return true;};
        await scanPaper({rec,b,feed,dex,feedUp:true,approve});
      }
    }
    return {dir,b};
  }finally{clock.restore();}
}
const replayOf=async dir=>(await replayRun(iterEvents(dir),{sets:{default:{}},cash:55})).sets.default.book;

test('W1. the held coin is sold on a DEX Screener price outside $6k-15k, and replay sells it the same way',async()=>{
  const {dir,b}=await run();
  assert.equal(b.log.length,2,'live bought, then sold on the DEX row');
  assert.equal(b.log[1].reason,'market cap');
  assert.deepEqual(logOf(await replayOf(dir)),logOf(b));
});

test('W2. the scan is recorded at the time its inputs were taken, before the decision runs',async()=>{
  const {dir}=await run({slowReview:4000});
  const ticks=[...iterEvents(dir)].filter(e=>e.type==='tick');
  assert.ok(ticks.length>0);
  for(const t of ticks)assert.equal(t.t%1000,500,'every scan is stamped at its own scan time, never after a slow review');
});

test('W3. a crash while holding: the next start records "stopped", so replay does not sell on later trades',async()=>{
  const {dir,b}=await run({lastTrade:15,crashAt:18});
  assert.equal(b.log.length,1,'live bought and never sold');
  const rep=await replayOf(dir);
  assert.deepEqual(logOf(rep),logOf(b));
  assert.ok(rep.pos,'replay still holds the coin');
});

test('W4. a rule of 0 for stake or stake share is refused; an order that fails in replay is counted, never a crash',async()=>{
  for(const k of ['stake','stakePct','exitCap','timeMs','profitUsd'])assert.match(loadRules(JSON.stringify({[k]:0})).error,new RegExp(k));
  const {dir}=await run();
  const out=await replayRun(iterEvents(dir),{sets:{bad:{stake:0}},cash:55});
  assert.equal(out.sets.bad.book.log.length,0);
  assert.ok(out.sets.bad.errors>0);
  assert.match(formatReplay(out),/orders that failed: \d+/);
});
