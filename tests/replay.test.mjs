// Upgrade 1: replay shares the live decision code. Fake data only, no network, no real clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {createRecorder,iterEvents} from '../record.mjs';
import {createFeed} from '../feed.mjs';
import {tapFeed,installClock,decide,exitFromTrade,recordTick,replayRun,loadRules,formatReplay,RULE_KEYS} from '../engine.mjs';
import {book,RULES} from '../strategy.mjs';

const mint='A'.repeat(40)+'pump';
const W='ABCDEFGHJKLMNPQRSTUV';
const T0=Date.UTC(2026,11,19,10,0,0);
const tmp=()=>fs.mkdtempSync(join(os.tmpdir(),'ghost-rep-'));
const logOf=b=>b.log.map(f=>[f.time,f.side,f.mint,f.qty,f.price,f.fee,f.reason]);

// A pretend live paper session. It does exactly what runner.mjs does: tap the feed into the recorder, record each
// tick, then call the shared decide() and exitFromTrade(). 20 rising buys, then a jump past $35k.
async function liveSession(dir,{rising=20}={}){
  const clock=installClock(T0);
  try{
    const rec=createRecorder({dir,now:()=>Date.now()});
    const feed=createFeed(),b=book(55);
    tapFeed(feed,(t,d)=>rec.record(t,d));
    rec.record('run',{running:true});
    feed.setSolUsd(100);
    const trade=(i,price,side='buy')=>feed.ingest({sig:'sig'+i+'x'.repeat(40),mint,wallet:'W'.repeat(43)+W[i%20],side,sol:1,tokens:1/price,price,time:Date.now()});
    for(let i=0;i<rising+4;i++){
      clock.set(T0+i*1000);
      const price=i<rising?1e-7*(1+0.004*i):4e-7;
      if(trade(i,price)&&b.pos?.mint===mint)await exitFromTrade(b,feed,mint,()=>true);
      clock.set(T0+i*1000+500);
      recordTick(rec,[],true); // the same value is recorded and used: the fake feed is "up"
      await decide({b,feed,dex:[],feedUp:true});
    }
    return b;
  }finally{clock.restore();}
}

test('P1. replay of a recorded session gives the same trades the live paper run made',async()=>{
  const dir=tmp(),live=await liveSession(dir);
  assert.equal(live.log.length,2,'the pretend live run bought once and sold once');
  assert.equal(live.log[1].reason,'market cap');
  const out=await replayRun(iterEvents(dir),{sets:{default:{}},cash:55});
  assert.deepEqual(logOf(out.sets.default.book),logOf(live));
  assert.equal(out.sets.default.book.cash,live.cash);
});

test('P2. replay knows nothing of the future: a cut-off recording gives a prefix of the full trades',async()=>{
  const dir=tmp();await liveSession(dir);
  const all=[...iterEvents(dir)];
  const full=logOf((await replayRun(all,{sets:{default:{}},cash:55})).sets.default.book);
  const cut=all.findIndex(e=>e.type==='trade'&&e.data.price>2e-7);
  const part=logOf((await replayRun(all.slice(0,cut),{sets:{default:{}},cash:55})).sets.default.book);
  assert.equal(full.length,2);assert.equal(part.length,1,'only the buy: the later jump was not visible');
  assert.deepEqual(part,full.slice(0,1));
});

test('P3. a rule set changes the result; the default set stays as it was; the book is never the live book',async()=>{
  const dir=tmp();await liveSession(dir);
  const out=await replayRun(iterEvents(dir),{sets:{default:{},early:{exitCap:10500},nobuy:{capMin:20000,capMax:30000}},cash:55});
  const n=k=>out.sets[k].book.log.length;
  assert.equal(n('default'),2);assert.equal(n('nobuy'),0);
  assert.equal(out.sets.early.book.log[1].reason,'market cap');
  assert.ok(out.sets.early.book.log[1].price<out.sets.default.book.log[1].price,'sold lower, earlier');
  assert.equal(out.days,1);assert.equal(out.coins,1);
});

test('P4. rules file: named sets or one flat set; unknown names and bad numbers are refused, never guessed',()=>{
  assert.deepEqual(loadRules('{"a":{"stake":3},"b":{}}').sets,{a:{stake:3},b:{}});
  assert.deepEqual(loadRules('{"stake":3}',  'mine').sets,{mine:{stake:3}});
  assert.match(loadRules('{"stake":"big"}').error,/stake/);
  assert.match(loadRules('{"a":{"stakee":3}}').error,/stakee/);
  assert.match(loadRules('not json').error,/JSON/);
  assert.deepEqual(loadRules(null).sets,{default:{}});
  assert.ok(RULE_KEYS.includes('exitCap')&&RULES.exitCap===35000&&RULES.capMin===8000&&RULES.stopPct===12);
});

test('P5. the replay text has the same numbers as the desk, days and coins, and says it cannot show our own price impact',async()=>{
  const dir=tmp();await liveSession(dir);
  const out=await replayRun(iterEvents(dir),{sets:{default:{}},cash:55});
  const text=formatReplay(out);
  assert.match(text,/1 day\(s\), 1 coin\(s\)/);
  assert.match(text,/default/);assert.match(text,/closed trades: 1/);
  assert.match(text,/cannot show how our own trades would have moved the price/i);
  assert.match(text,/not a promise/i);
});

test('P6. a recorder that cannot write never stops the bot',()=>{
  const file=join(tmp(),'afile');fs.writeFileSync(file,'x');
  const r=createRecorder({dir:join(file,'sub'),now:()=>T0});
  assert.doesNotThrow(()=>{r.record('token',{a:1});r.maintain();});
  assert.ok(r.info().errors>=1);
});
