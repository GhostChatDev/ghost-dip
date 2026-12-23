import test from 'node:test';
import assert from 'node:assert/strict';
import {safety} from '../safety.mjs';
import {createFeed} from '../feed.mjs';
import {book} from '../strategy.mjs';
import {scanPaper,tapFeed,exitFromTrade,replayRun,installClock} from '../engine.mjs';

const safe={creatorSold:false,buyers30:8,topShare:0.35};
for(const [label,patch,why] of [
  ['creator sold',{creatorSold:true},'creator sold'],
  ['creator unknown',{creatorSold:null},'creator unknown'],
  ['concentrated buying',{topShare:0.36},'one wallet holds the buying'],
  ['too few buyers',{buyers30:7},'too few different buyers'],
  ['missing buyer share',{topShare:null},'buyer share unknown'],
  ['at both thresholds',{},null]
])test(label,()=>assert.deepEqual(safety({...safe,...patch}),{ok:why===null,why}));

const mint='A'.repeat(44),creator='B'.repeat(44),start=Date.UTC(2026,11,23);
async function run({known=true,sellInReview=false}={}){
  const clock=installClock(start),events=[],b=book(55),feed=createFeed();
  const record=(type,data,t=Date.now())=>events.push({type,data,t});
  tapFeed(feed,record);
  let calls=0,verdict;
  const trade=(i,price,wallet,side='buy')=>{
    clock.set(start+i*100);
    assert.equal(feed.ingest({mint,sig:'trade'+i,wallet,side,sol:1,tokens:1/price,price,time:Date.now()}),true);
  };
  const sell=()=>trade(18,1.06e-7,creator,'sell');
  const tick=()=>scanPaper({rec:{record},b,feed,feedUp:true,paperSafety:true,onSafety:v=>{verdict=v;},
    approve:async()=>{calls++;if(sellInReview)sell();return true;}});
  try{
    feed.setSolUsd(100);feed.addToken({mint,creator:known?creator:null});
    for(let i=0;i<17;i++)trade(i,(1+i*0.004)*1e-7,'C'.repeat(43)+'ABCDEFGHJKLMNPQRS'[i]);
    await tick();
    trade(17,1.07e-7,'E'.repeat(44));
    const result=await tick();
    if(known&&!sellInReview){
      assert.equal(result,'Buy: rising momentum');sell();
      assert.equal(await exitFromTrade(b,feed,mint,()=>true,undefined,true),'creator sold');
    }
    return {b,events,calls,verdict,result};
  }finally{clock.restore();}
}

test('unknown creator is refused before AI review',async()=>{
  const {b,calls,verdict,result}=await run({known:false});
  assert.equal(calls,0);assert.equal(b.pos,null);
  assert.equal(verdict.why,'creator unknown');assert.match(result,/creator unknown/);
});

test('a creator sale during review blocks the fill',async()=>{
  const {b,calls,verdict,result}=await run({sellInReview:true});
  assert.equal(calls,1);assert.equal(b.pos,null);
  assert.equal(verdict.why,'creator sold');assert.match(result,/creator sold/);
});

test('paper exits on the creator sale; replay matches that exit',async()=>{
  const {b,calls,events}=await run();
  assert.equal(calls,1);assert.equal(b.pos,null);assert.equal(b.log[1].reason,'creator sold');
  const replay=(await replayRun(events)).sets.default;
  assert.equal(replay.errors,0);assert.deepEqual(replay.book.log,b.log);
});
