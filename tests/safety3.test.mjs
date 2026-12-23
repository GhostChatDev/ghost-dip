import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeed,parseNewToken} from '../feed.mjs';
import {confirmTrades} from '../net.mjs';
import {book} from '../strategy.mjs';
import {scanPaper,scanBoth,tapFeed,replayRun,installClock} from '../engine.mjs';

const A='A'.repeat(44),B='D'.repeat(44),creator='B'.repeat(44),curve='E'.repeat(44),start=Date.UTC(2026,11,23);
const wallet=i=>'C'.repeat(43)+'ABCDEFGHJKLMNPQRSTUVW'[i];

// Two safe-looking coins with rising prices; A has one more buy, so it is the first choice.
async function live({confirm=null,unsafeA=false,quotes=null}={}){
  const clock=installClock(start),events=[],b=book(55),feed=createFeed(),reserve={[A]:1e9,[B]:1e9};
  tapFeed(feed,(type,data,t=Date.now())=>events.push({type,data,t}));
  const trade=(mint,i,price)=>{
    clock.set(start+i*100);reserve[mint]-=1/price;
    assert.equal(feed.ingest({mint,sig:mint[0]+i,wallet:wallet(i),side:'buy',sol:1,tokens:1/price,price,time:Date.now(),reserve:reserve[mint]}),true);
  };
  let calls=0;
  const tick=()=>scanPaper({rec:{record:(type,data,t)=>events.push({type,data,t})},b,feed,feedUp:true,paperSafety:true,confirm,quotes,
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

test('a trade found missing while waiting for quotes blocks the fill',async()=>{
  let sold=false;
  const {b,calls}=await live({confirm:async()=>!sold,quotes:async()=>{sold=true;return {buy:{price:1.07e-5},sell:{price:1.07e-5}};}});
  assert.equal(calls,1);assert.equal(b.pos,null);
});

test('when the chain refuses the first coin, the next coin is bought, live and in replay',async()=>{
  const {b,events}=await live({confirm:async mint=>mint!==A});
  assert.equal(b.pos.mint,B);
  assert.deepEqual((await replayRun(events)).sets.default.book.log,b.log);
});


test('replay skips the coin live skipped and buys the next one, as live did',async()=>{
  const {b,events}=await live({unsafeA:true});
  assert.equal(b.pos.mint,B);
  assert.deepEqual((await replayRun(events)).sets.default.book.log,b.log);
});

test('the chain check needs every transaction back to the launch',async()=>{
  const feed=createFeed();
  feed.addToken({mint:A,creator,curve,sig:'born',reserve:1000});
  feed.ingest({mint:A,sig:'s1:3',wallet:wallet(0),side:'buy',sol:1,tokens:10,price:0.1,time:Date.now(),reserve:990});
  const chain=(...list)=>({fetchFn:async()=>({ok:true,json:async()=>({result:list.map(x=>typeof x==='string'?{signature:x,err:null}:x)})})});
  assert.equal(await confirmTrades(feed,A,chain('s1','born')),true);
  assert.equal(await confirmTrades(feed,A,chain({signature:'x',err:{}},'s1','born')),true,'a failed transaction moved nothing');
  assert.equal(await confirmTrades(feed,A,chain('sale','buyback','s1','born')),false,'a missed sale and buy that leave the count unchanged');
  assert.equal(await confirmTrades(feed,A,chain('s1')),false,'the list does not reach the launch');
  assert.equal(await confirmTrades(feed,A,{fetchFn:async()=>{throw Error('offline');}}),false);
  assert.equal(await confirmTrades(feed,B,chain('born')),false,'unknown coin');
});

test('a trade that arrives before the launch message still counts',()=>{
  const feed=createFeed();
  feed.ingest({mint:A,sig:'s',wallet:wallet(0),side:'buy',sol:1,tokens:10,price:0.1,time:Date.now(),reserve:990});
  feed.addToken({mint:A,creator,reserve:1000});
  assert.equal(feed.safetyOf(A).creatorSold,false);
});

test('the coin account is read under the name the live feed uses',()=>{
  assert.equal(parseNewToken({txType:'create',mint:A,bondingCurveKey:curve}).curve,curve);
  assert.equal(parseNewToken({txType:'create',mint:A,signature:'born'}).sig,'born');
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

test('the rules-only book skips the coin the chain refused and buys the next one, like the paper book',async()=>{
  const clock=installClock(start),b=book(55),shadow=book(55),feed=createFeed(),reserve={[A]:1e9,[B]:1e9};
  const trade=(mint,i,price)=>{
    clock.set(start+i*100);reserve[mint]-=1/price;
    feed.ingest({mint,sig:mint[0]+i,wallet:wallet(i),side:'buy',sol:1,tokens:1/price,price,time:Date.now(),reserve:reserve[mint]});
  };
  const tick=()=>scanBoth({b,shadow,feed,feedUp:true,paperSafety:true,confirm:async mint=>mint!==A});
  try{
    feed.setSolUsd(100);for(const mint of [A,B])feed.addToken({mint,creator,reserve:1e9});
    for(let i=0;i<17;i++){trade(A,i,(1+i*0.004)*1e-7);if(i)trade(B,i,(1+i*0.004)*1e-7);}
    await tick();trade(A,17,1.07e-7);trade(B,17,1.07e-7);await tick();
    assert.equal(b.pos?.mint,B);assert.equal(shadow.pos?.mint,B);
  }finally{clock.restore();}
});
