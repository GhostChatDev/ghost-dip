import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeed,parseNewToken} from '../feed.mjs';
import {confirmTrades} from '../net.mjs';
import {book} from '../strategy.mjs';
import {scanPaper,scanBoth,tapFeed,replayRun,installClock} from '../engine.mjs';

const A='A'.repeat(44),B='D'.repeat(44),creator='B'.repeat(44),curve='E'.repeat(44),start=Date.UTC(2026,11,23);
const wallet=i=>'C'.repeat(43)+'ABCDEFGHJKLMNPQRSTUVW'[i];

// Two safe-looking coins with rising prices; A has one more buy, so it is the first choice.
async function live({confirm=null,unsafeA=false}={}){
  const clock=installClock(start),events=[],b=book(55),feed=createFeed(),reserve={[A]:1e9,[B]:1e9};
  tapFeed(feed,(type,data,t=Date.now())=>events.push({type,data,t}));
  const trade=(mint,i,price)=>{
    clock.set(start+i*100);reserve[mint]-=1/price;
    assert.equal(feed.ingest({mint,sig:mint[0]+i,wallet:wallet(i),side:'buy',sol:1,tokens:1/price,price,time:Date.now(),reserve:reserve[mint]}),true);
  };
  let calls=0;
  const tick=()=>scanPaper({rec:{record:(type,data,t)=>events.push({type,data,t})},b,feed,feedUp:true,paperSafety:true,confirm,
    approve:async()=>{calls++;return true;}});
  try{
    feed.setSolUsd(100);
    for(const mint of [A,B])feed.addToken({mint,creator,reserve:1e9});
    for(let i=0;i<17;i++){trade(A,i,(1+i*0.004)*1e-7);if(i)trade(B,i,(1+i*0.004)*1e-7);}
    if(unsafeA){const real=feed.safetyOf;feed.safetyOf=m=>m===A?{creatorSold:true}:real(m);}
    await tick();trade(A,17,1.07e-7);trade(B,17,1.07e-7);
    const result=await tick();
    return {b,events,calls,result};
  }finally{clock.restore();}
}

test('a coin the chain does not confirm is never reviewed or bought, live or in replay',async()=>{
  const {b,calls,events}=await live({confirm:async()=>false});
  assert.equal(calls,0);assert.equal(b.pos,null);
  assert.deepEqual((await replayRun(events)).sets.default.book.log,[]);
});

test('a trade found missing during the review blocks the fill',async()=>{
  let n=0;
  const {b,calls}=await live({confirm:async()=>++n%2===1});
  assert.equal(calls,1);assert.equal(b.pos,null);
});

test('replay skips the coin live skipped and buys the next one, as live did',async()=>{
  const {b,events}=await live({unsafeA:true});
  assert.equal(b.pos.mint,B);
  assert.deepEqual((await replayRun(events)).sets.default.book.log,b.log);
});

test('the chain check compares the coin account with the newest trade seen',async()=>{
  const feed=createFeed();
  feed.addToken({mint:A,creator,curve,reserve:1000});
  feed.ingest({mint:A,sig:'s',wallet:wallet(0),side:'buy',sol:1,tokens:10,price:0.1,time:Date.now(),reserve:990});
  const account=left=>async()=>{
    const d=Buffer.alloc(49);Buffer.from('17b7f83760d8ac60','hex').copy(d);d.writeBigUInt64LE(BigInt(left*1e6),8);
    return {ok:true,json:async()=>({result:{value:{data:[d.toString('base64'),'base64']}}})};
  };
  assert.equal(await confirmTrades(feed,A,{fetchFn:account(990)}),true);
  assert.equal(await confirmTrades(feed,A,{fetchFn:account(1000)}),false,'a last trade we never saw, such as a creator sale');
  assert.equal(await confirmTrades(feed,A,{fetchFn:async()=>{throw Error('offline');}}),false);
  assert.equal(await confirmTrades(feed,B,{fetchFn:account(990)}),false,'unknown coin');
});

test('a trade that arrives before the launch message still counts',()=>{
  const feed=createFeed();
  feed.ingest({mint:A,sig:'s',wallet:wallet(0),side:'buy',sol:1,tokens:10,price:0.1,time:Date.now(),reserve:990});
  feed.addToken({mint:A,creator,reserve:1000});
  assert.equal(feed.safetyOf(A).creatorSold,false);
});

test('the coin account is read under the name the live feed uses',()=>{
  assert.equal(parseNewToken({txType:'create',mint:A,bondingCurveKey:curve}).curve,curve);
});

test('the rules-only book also waits for the chain check',async()=>{
  const clock=installClock(start),b=book(55),shadow=book(55),feed=createFeed();
  let reserve=1e9;
  const trade=(i,price)=>{
    clock.set(start+i*100);reserve-=1/price;
    feed.ingest({mint:A,sig:'s'+i,wallet:wallet(i),side:'buy',sol:1,tokens:1/price,price,time:Date.now(),reserve});
  };
  const tick=()=>scanBoth({b,shadow,feed,feedUp:true,paperSafety:true,confirm:async()=>false});
  try{
    feed.setSolUsd(100);feed.addToken({mint:A,creator,reserve});
    for(let i=0;i<17;i++)trade(i,(1+i*0.004)*1e-7);
    await tick();trade(17,1.07e-7);await tick();
    assert.equal(b.pos,null);assert.equal(shadow.pos,null);
  }finally{clock.restore();}
});
