// Review fixes for the two books: every AI answer is charged, the AI's own blocks do not filter the Rules book,
// the desk's AI book is not wiped by an answer on another coin, and "same tape" comes from the books themselves.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {createRecorder,iterEvents} from '../record.mjs';
import {createFeed} from '../feed.mjs';
import {tapFeed,installClock,scanPaper,exitFromTrade,replayRun} from '../engine.mjs';
import {book} from '../strategy.mjs';
import {report} from '../desk.mjs';

const mint='C'.repeat(40)+'pump',other='D'.repeat(40)+'pump';
const W='ABCDEFGHJKLMNPQRSTUV',T0=Date.UTC(2026,11,21,12,0,0),CASH=55;

// A live-style session: the review says no twice (0.002 each), then yes. It writes into the AI log the way the live gate does.
async function live(){
  const dir=fs.mkdtempSync(join(os.tmpdir(),'ghost-books2-'));
  const clock=installClock(T0),aiLog=[];
  try{
    const rec=createRecorder({dir,now:()=>Date.now()});
    const feed=createFeed(),b=book(CASH);let calls=0;
    tapFeed(feed,(t,d)=>rec.record(t,d));
    rec.record('run',{running:true});feed.setSolUsd(100);
    const approve=async q=>{calls++;aiLog.push({at:Date.now(),mint:q.mint,cost:0.002,pass:calls>2});return calls>2;};
    for(let i=0;i<24;i++){
      clock.set(T0+i*1000);
      const price=i<20?1e-7*(1+0.004*i):4e-7;
      if(feed.ingest({sig:'sig'+i+'x'.repeat(40),mint,wallet:'W'.repeat(43)+W[i%20],side:'buy',sol:1,tokens:1/price,price,time:Date.now()})&&b.pos?.mint===mint)await exitFromTrade(b,feed,mint,()=>true);
      clock.set(T0+i*1000+500);
      await scanPaper({rec,b,feed,dex:[],feedUp:true,running:()=>true,approve,aiLog});
    }
    return {events:[...iterEvents(dir)],aiLog,calls};
  }finally{clock.restore();}
}

test('R1. the live loop records every AI answer with its cost, and replay charges all of them',async()=>{
  const {events,aiLog}=await live();
  assert.ok(aiLog.length>=3,'the review was asked at least three times');
  const recorded=events.filter(e=>Array.isArray(e.data?.ai)).flatMap(e=>e.data.ai);
  const total=aiLog.reduce((n,x)=>n+x.cost,0);
  assert.ok(Math.abs(recorded.reduce((n,x)=>n+x.cost,0)-total)<1e-12,'the tape holds the real cost of every answer');
  const out=await replayRun(events,{sets:{default:{}},cash:CASH,books:true});
  assert.ok(Math.abs(out.books.ai.aiCost-total)<1e-12,'replay charges every answer, not only the first per coin');
  assert.equal(out.books.rules.aiCost,0);
});

test('R2. the AI\'s own blocks do not filter the Rules book; the latest AI answer decides the AI book',async()=>{
  const {events}=await live();
  const out=await replayRun(events,{sets:{default:{}},cash:CASH,books:true});
  const buys=b=>b.log.filter(f=>f.side==='buy');
  assert.equal(buys(out.books.rules.book).length,1,'rules only buys on the first scan that qualifies');
  assert.equal(buys(out.books.ai.book).length,1,'the AI book buys once the AI said yes');
  assert.ok(buys(out.books.ai.book)[0].time>buys(out.books.rules.book)[0].time,'the AI book bought later: it waited for the pass');
});

test('R3. same tape and cash are measured from the books, and a different tape is seen as different',async()=>{
  const {events}=await live();
  const a=await replayRun(events,{sets:{default:{}},cash:CASH,books:true});
  assert.equal(a.books.sameTape,true);
  assert.equal(a.books.rules.tape,a.books.ai.tape);
  assert.equal(a.books.rules.cash,CASH);
  assert.equal(a.books.ai.cash,CASH);
  const cut=await replayRun(events.slice(0,events.length-6),{sets:{default:{}},cash:CASH,books:true});
  assert.notEqual(cut.books.rules.tape,a.books.rules.tape,'a shorter tape gives a different tape value');
  assert.notEqual(cut.books.rules.events,a.books.rules.events);
  const rich=await replayRun(events,{sets:{default:{}},cash:99,books:true});
  assert.equal(rich.books.rules.cash,99);assert.equal(rich.books.ai.cash,99);
});

test('R5. replay: an old AI "yes" is not reused on a later scan, and a tape with no AI answers says so',async()=>{
  const {events}=await live();
  // Keep the AI answers only on the first tick that has one; later scans have the ai field but no answer for the coin.
  const stale=events.map(e=>e.type==='tick'&&Array.isArray(e.data?.ai)&&e.data.ai.some(x=>x.pass)?e:e.type==='tick'?{...e,data:{...e.data,ai:[]}}:e);
  const out=await replayRun(stale,{sets:{default:{}},cash:CASH,books:true});
  const first=events.find(e=>e.type==='tick'&&e.data.ai?.some(x=>x.pass));
  const aiBuys=out.books.ai.book.log.filter(f=>f.side==='buy');
  assert.ok(aiBuys.every(f=>f.time<=first.t+1),'the AI book buys only on the scan where the AI answered');
  const old=events.map(e=>e.type==='tick'?{...e,data:{rows:e.data.rows,feedUp:e.data.feedUp,blocked:e.data.blocked}}:e);
  const text=(await import('../engine.mjs')).formatReplay(await replayRun(old,{sets:{default:{}},cash:CASH,books:true}));
  assert.match(text,/WARNING: this recording holds no AI answers/);
  assert.match(text,/AI cost: not recorded/);
});

test('R4. desk: a wait on another coin does not wipe the trades the AI approved',()=>{
  const b=book(55),t=Date.now()-10000;
  const fill=(side,m,time,price)=>b.log.push({time,mode:'paper',side,mint:m,qty:10,price,fee:0.1,reason:'x'});
  fill('buy',mint,t,1);fill('sell',mint,t+1000,2);
  fill('buy',other,t+2000,1);fill('sell',other,t+3000,0.5);
  b.cash=55+9.8-5.1;
  const aiLog=[{at:t-1,mint,cost:0.002,pass:true},{at:t+1999,mint:other,cost:0.002,pass:false},{at:t+5000,mint:other,cost:0.002,pass:false}];
  const r=report(b,[],null,null,[],[],null,aiLog);
  assert.equal(r.books.rules,null,'the AI gated this book, so the desk does not pretend it is rules only');
  assert.equal(r.books.ai.closed,1,'only the trade the AI approved');
  assert.equal(r.books.ai.wins,1);
  assert.ok(r.books.ai.net>0,'the approved win is kept; the unapproved loss is not counted');
  const off=report(b,[],null,null,[],[],null,[]);
  assert.equal(off.books.rules.closed,2,'with no AI answers the live book is the rules book');
  assert.ok(Math.abs(r.books.ai.aiCost-0.006)<1e-9);
  assert.ok(Math.abs(r.books.ai.netAfterAi-(r.books.ai.net-0.006))<1e-6);
});
