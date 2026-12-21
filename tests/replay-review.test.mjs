// Second review of upgrade 1: replay must follow what the live run really did: Stop/Start, the optional review, priority coins.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {createRecorder,iterEvents} from '../record.mjs';
import {createFeed} from '../feed.mjs';
import {tapFeed,installClock,decide,exitFromTrade,recordTick,recordReview,replayRun} from '../engine.mjs';
import {book} from '../strategy.mjs';

const mint='A'.repeat(40)+'pump',W='ABCDEFGHJKLMNPQRSTUV',T0=Date.UTC(2026,11,19,10,0,0);
const logOf=b=>b.log.map(f=>[f.time,f.side,f.qty,f.price,f.fee,f.reason]);

// Pretend live run, written the way runner.mjs does it: Stop/Start are recorded, a stopped bot makes no decisions and
// records no scan, the review answer is recorded, and the scan is recorded after the decision.
async function session({stopAt=null,approve=async()=>true}={}){
  const dir=fs.mkdtempSync(join(os.tmpdir(),'ghost-rv-'));
  const clock=installClock(T0);
  try{
    const rec=createRecorder({dir,now:()=>Date.now()}),feed=createFeed(),b=book(55);
    tapFeed(feed,(t,d)=>rec.record(t,d));
    let running=true;rec.record('run',{running:true});
    feed.setSolUsd(100);
    const ask=recordReview(rec,approve);
    for(let i=0;i<24;i++){
      clock.set(T0+i*1000);
      if(i===stopAt){running=false;rec.record('run',{running:false});}
      const price=i<20?1e-7*(1+0.004*i):4e-7;
      if(feed.ingest({sig:'sig'+i+'x'.repeat(40),mint,wallet:'W'.repeat(43)+W[i%20],side:'buy',sol:1,tokens:1/price,price,time:Date.now()})&&running)
        await exitFromTrade(b,feed,mint,()=>running);
      clock.set(T0+i*1000+500);
      if(running){await decide({b,feed,dex:[],feedUp:true,approve:ask});recordTick(rec,[],true);}
    }
    return {dir,b};
  }finally{clock.restore();}
}
const replayOf=async dir=>logOf((await replayRun(iterEvents(dir),{sets:{default:{}},cash:55})).sets.default.book);

test('V1. Stop is recorded: a replay does not sell while the live bot was stopped',async()=>{
  const {dir,b}=await session({stopAt:17});
  assert.equal(b.log.length,1,'live bought, then was stopped and never sold');
  assert.deepEqual(await replayOf(dir),logOf(b));
});

test('V2. the review answer is recorded: a blocked entry stays blocked in replay',async()=>{
  const {dir,b}=await session({approve:async()=>false});
  assert.equal(b.log.length,0,'live: review blocked every entry');
  assert.deepEqual(await replayOf(dir),[]);
});

test('V3. an approved review replays as approved (same trades as live)',async()=>{
  const {dir,b}=await session({approve:async()=>true});
  assert.equal(b.log.length,2);
  assert.deepEqual(await replayOf(dir),logOf(b));
});

test('V4. a priority (DEX Screener) coin is recorded with its mark and replays without error',async()=>{
  const dir=fs.mkdtempSync(join(os.tmpdir(),'ghost-pr-'));
  const clock=installClock(T0);
  try{
    const rec=createRecorder({dir,now:()=>Date.now()}),feed=createFeed();
    tapFeed(feed,(t,d)=>rec.record(t,d));
    feed.addDex([{mint,cap:9000,buys:20,sells:2}]);
  }finally{clock.restore();}
  const ev=[...iterEvents(dir)];
  assert.deepEqual(ev.map(e=>[e.type,e.data.prio]),[['token',true]]);
  const out=await replayRun(ev,{sets:{default:{}},cash:55});
  assert.equal(out.coins,1);
});
