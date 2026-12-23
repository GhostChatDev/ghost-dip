import test from 'node:test';
import assert from 'node:assert/strict';
import {safety} from '../safety.mjs';
import {createFeed,parseNewToken} from '../feed.mjs';
import {parseTradeEvent,TRADE_DISC} from '../pumplogs.mjs';
import {report} from '../desk.mjs';
import {deskPage} from '../deskpage.mjs';
import {book,RULES} from '../strategy.mjs';
import {scanPaper,tapFeed,exitFromTrade,replayRun,installClock} from '../engine.mjs';

const safe={creatorSold:false,buyers30:8,topShare:0.35};
for(const [patch,why] of [
  [{creatorSold:true},'creator sold'],[{creatorSold:null},'creator unknown'],
  [{topShare:0.36},'one wallet holds the buying'],[{buyers30:7},'too few different buyers'],
  [{topShare:null},'buyer share unknown'],[{},null]
])test(why??'both thresholds pass',()=>assert.deepEqual(safety({...safe,...patch}),{ok:why===null,why}));

const mint='A'.repeat(44),creator='B'.repeat(44),start=Date.UTC(2026,11,23);
async function run({known=true,sellInReview=false,rules,aiLog=null}={}){
  const clock=installClock(start),events=[],b=book(55),feed=createFeed();
  const record=(type,data,t=Date.now())=>events.push({type,data,t});
  tapFeed(feed,record);
  let calls=0,verdict,reserve=1e9;
  const trade=(i,price,wallet,side='buy')=>{
    clock.set(start+i*100);
    reserve+=side==='buy'?-1/price:1/price;
    assert.equal(feed.ingest({mint,sig:'trade'+i,wallet,side,sol:1,tokens:1/price,price,time:Date.now(),reserve}),true);
  };
  const sell=()=>trade(18,1.06e-7,creator,'sell');
  const tick=()=>scanPaper({rec:{record},b,feed,feedUp:true,paperSafety:true,onSafety:v=>{verdict=v;},
    ...(rules?{rules}:{}),aiLog,approve:async()=>{calls++;aiLog?.push({mint,cost:0.01});if(sellInReview)sell();return true;}});
  try{
    feed.setSolUsd(100);feed.addToken({mint,creator:known?creator:null,reserve});
    for(let i=0;i<17;i++)trade(i,(1+i*0.004)*1e-7,'C'.repeat(43)+'ABCDEFGHJKLMNPQRS'[i]);
    await tick();trade(17,1.07e-7,'E'.repeat(44));
    const result=await tick();
    if(known&&!sellInReview&&!rules){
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
  const {b,calls,verdict,result,events}=await run({sellInReview:true});
  assert.equal(calls,1);assert.equal(b.pos,null);
  assert.equal(verdict.why,'creator sold');assert.match(result,/creator sold/);
  const replay=(await replayRun(events)).sets.default;
  assert.equal(replay.errors,0);assert.deepEqual(replay.book.log,[]); // replay must not buy what the live run refused
});

test('replay can buy a safe coin the live rules never reached',async()=>{
  const {b,events}=await run({rules:{...RULES,capMin:14000}});
  assert.equal(b.pos,null);
  const replay=(await replayRun(events)).sets.default;
  assert.equal(replay.errors,0);assert.equal(replay.book.log[0]?.side,'buy');
});

test('replay still counts the AI cost of a review whose coin was then refused',async()=>{
  const {events}=await run({sellInReview:true,aiLog:[]});
  const set=(await replayRun(events,{books:true})).sets['Rules+AI'];
  assert.equal(set.aiCost,0.01);assert.deepEqual(set.book.log,[]);
});

test('a sale the app could have missed leaves the creator unknown, never safe',()=>{
  const clock=installClock(start);
  // A coin launched with 1000 tokens left; each buy takes 10. Returns what the feed knows about the creator.
  const seen=(reserves)=>{
    const feed=createFeed();feed.addToken({mint,creator,reserve:1000});
    reserves.forEach((reserve,i)=>feed.ingest({mint,sig:'t'+i,wallet:'C'.repeat(44),side:'buy',sol:1,tokens:10,price:0.1,time:start,reserve}));
    return feed.safetyOf(mint).creatorSold;
  };
  try{
    assert.equal(seen([]),null,'no trade seen yet');
    assert.equal(seen([990,980]),false,'every trade since launch');
    assert.equal(seen([980,990]),false,'they may arrive out of order');
    assert.equal(seen([995,985]),null,'something happened before the first trade we saw, such as a creator sale');
    assert.equal(seen([990,975]),null,'a hole in the middle');
    assert.equal(seen([990,undefined]),null,'a trade with no count');
    const feed=createFeed();feed.addToken({mint,creator});
    assert.equal(feed.safetyOf(mint).creatorSold,null,'launch count unknown');
  }finally{clock.restore();}
});

// The page's own draw() on stand-in elements: what does the safety panel say?
function panel(safety,extra={}){
  const nodes=new Map();
  const node=()=>new Proxy({style:{setProperty(){}},dataset:{},children:[]},{get(t,k){if(k in t)return t[k];
    if(['append','appendChild','replaceChildren','setAttribute','addEventListener','setProperty'].includes(k))return()=>{};
    return undefined;},set(t,k,v){t[k]=v;return true;}});
  const get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
  const code=deskPage.slice(deskPage.indexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  const document={getElementById:get,createElement:node,createElementNS:node,createTextNode:node};
  const {draw}=new Function('document','fetch','location','setInterval',code+';return {draw};')(document,async()=>({ok:false}),{hash:''},()=>0);
  draw({...report(book(55),[]),running:true,message:'Scanning',at:Date.now(),ai:0,paperSafetyActive:true,safety,...extra});
  return {text:get('papersafetytext').textContent,hidden:get('papersafety').hidden};
}
test('the desk shows the latest safety verdict, for paper only',()=>{
  assert.deepEqual(panel({mint,ok:false,why:'creator sold'}),{text:'Refused: creator sold · AAAAAAAA…',hidden:false});
  assert.equal(panel({mint,ok:true,why:null}).text,'Passed the paper checks · AAAAAAAA…');
  assert.equal(panel(null).text,'No paper safety verdict yet.');
  assert.equal(panel(null,{mode:'live'}).hidden,true);
  assert.match(deskPage,/body\.details #papersafety:not\(\[hidden\]\)\{display:block\}/);
});

test('the launch message and the chain event both carry the token count',()=>{
  const m=parseNewToken({txType:'create',mint,traderPublicKey:creator,vTokensInBondingCurve:1023529411.764706});
  assert.equal(m.reserve,1023529411.764706);
  const b=Buffer.alloc(113);Buffer.from(TRADE_DISC,'hex').copy(b);
  b.writeBigUInt64LE(1000000000n,40);b.writeBigUInt64LE(5000000n,48);b[56]=1;
  b.writeBigInt64LE(1700000000n,89);b.writeBigUInt64LE(1018529411764706n,105);
  assert.equal(parseTradeEvent(b.toString('base64')).reserve,1018529411.764706);
});

test('paper exits on the creator sale; replay matches that exit',async()=>{
  const {b,calls,events}=await run();
  assert.equal(calls,1);assert.equal(b.pos,null);assert.equal(b.log[1].reason,'creator sold');
  const replay=(await replayRun(events)).sets.default;
  assert.equal(replay.errors,0);assert.deepEqual(replay.book.log,b.log);
});
