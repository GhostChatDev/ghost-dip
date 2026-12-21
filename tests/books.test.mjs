// Two paper books on one tape: Rules (rules only) and Rules+AI.
// Recorded AI answers only. No key, no network, no live clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {createRecorder,iterEvents} from '../record.mjs';
import {createFeed} from '../feed.mjs';
import {tapFeed,installClock,scanPaper,exitFromTrade,replayRun,formatReplay,booksFrom} from '../engine.mjs';
import {book} from '../strategy.mjs';
import {report} from '../desk.mjs';

const mint='B'.repeat(40)+'pump';
const W='ABCDEFGHJKLMNPQRSTUV';
const T0=Date.UTC(2026,11,21,12,0,0);
const CASH=55;
const tmp=()=>fs.mkdtempSync(join(os.tmpdir(),'ghost-books-'));

// A recorded review answer, the way the live loop writes it: mint, pass, and the real cost.
const answer=(pass,cost=0.001)=>({mint,pass,cost,at:Date.now(),role:'decision',said:pass?'BUY':'WAIT'});

// Pretend live paper session. The rules book is what scanPaper fills. The AI answers are recorded on the same ticks.
async function session({pass=true,cost=0.001,rising=20}={}){
  const dir=tmp();
  const clock=installClock(T0);
  try{
    const rec=createRecorder({dir,now:()=>Date.now()});
    const feed=createFeed(),b=book(CASH);
    tapFeed(feed,(t,d)=>rec.record(t,d));
    rec.record('run',{running:true});
    feed.setSolUsd(100);
    const trade=(i,price)=>feed.ingest({sig:'sig'+i+'x'.repeat(40),mint,wallet:'W'.repeat(43)+W[i%20],side:'buy',sol:1,tokens:1/price,price,time:Date.now()});
    for(let i=0;i<rising+4;i++){
      clock.set(T0+i*1000);
      const price=i<rising?1e-7*(1+0.004*i):4e-7;
      if(trade(i,price)&&b.pos?.mint===mint)await exitFromTrade(b,feed,mint,()=>true);
      clock.set(T0+i*1000+500);
      const ai=i===14?[answer(pass,cost)]:[];
      await scanPaper({rec,b,feed,dex:[],feedUp:true,running:()=>true,ai});
    }
    return {dir,b,events:[...iterEvents(dir)]};
  }finally{clock.restore();}
}

const netOf=b=>{
  let cost=0,net=0,open=false,closed=0,wins=0;
  for(const f of b.log){
    if(f.side==='buy'){cost=f.price*f.qty+f.fee;open=true;continue;}
    if(!open)continue;
    const n=f.qty*f.price-f.fee-cost;
    net+=n;closed++;if(n>0)wins++;open=false;
  }
  return {net,closed,wins};
};

test('B1. both books are built from the same tape and the same starting cash',async()=>{
  const {dir,events}=await session({pass:false,cost:0.004});
  const out=await replayRun(events,{sets:{default:{}},cash:CASH,books:true});
  const books=booksFrom(out);
  assert.equal(books.rules.name,'Rules');
  assert.equal(books.ai.name,'Rules+AI');
  assert.equal(books.rules.cash,CASH);
  assert.equal(books.ai.cash,CASH);
  assert.equal(books.rules.events,events.length);
  assert.equal(books.ai.events,events.length);
  assert.equal(books.rules.tape,books.ai.tape);
  assert.equal(books.tape,dir?events.length:events.length);
  assert.ok(events.some(e=>Array.isArray(e.data?.ai)&&e.data.ai.length===1),'the recorded AI answer is on the tape');
  assert.equal(books.ai.aiCost,0.004);
  assert.equal(books.rules.aiCost,0);
});

test('B2. a recorded skip changes only the AI book; rules still buy on the same tape',async()=>{
  const {events,b}=await session({pass:false,cost:0.002});
  const out=await replayRun(events,{sets:{default:{}},cash:CASH,books:true});
  const books=booksFrom(out);
  assert.equal(netOf(books.rules.book).closed,netOf(b).closed);
  assert.equal(netOf(books.rules.book).closed,1,'rules-only closed the trade the live rules book closed');
  assert.equal(netOf(books.ai.book).closed,0,'recorded WAIT blocks the AI book only');
  assert.equal(books.ai.aiCost,0.002);
  assert.equal(books.rules.start,books.ai.start);
});

test('B3. a recorded pass gives both books the same trades, and AI cost comes off only the AI book',async()=>{
  const {events}=await session({pass:true,cost:0.003});
  const out=await replayRun(events,{sets:{default:{}},cash:CASH,books:true});
  const books=booksFrom(out);
  assert.equal(netOf(books.rules.book).closed,1);
  assert.equal(netOf(books.ai.book).closed,1);
  assert.equal(netOf(books.ai.book).wins,netOf(books.rules.book).wins);
  assert.equal(books.rules.aiCost,0);
  assert.equal(books.ai.aiCost,0.003);
  const rulesNet=report(books.rules.book,[]).realized;
  const aiNet=report(books.ai.book,[]).realized;
  assert.equal(aiNet,rulesNet);
  assert.equal(Number((aiNet-books.ai.aiCost).toFixed(6)),books.ai.netAfterAi);
});

test('B4. replay text prints both books: closes, wins, net after fees, AI cost, net after fees and AI cost',async()=>{
  const {events}=await session({pass:false,cost:0.0015});
  const text=formatReplay(await replayRun(events,{sets:{default:{}},cash:CASH,books:true}));
  assert.match(text,/Rules:/);
  assert.match(text,/Rules\+AI:/);
  assert.match(text,/closed trades: 1/);
  assert.match(text,/closed trades: 0/);
  assert.match(text,/wins: /);
  assert.match(text,/net after fees: /);
  assert.match(text,/AI cost: \$0\.00/);
  assert.match(text,/AI cost: \$0\.0015/);
  assert.match(text,/net after fees and AI cost: /);
  assert.doesNotMatch(text,/openrouter|api\.|Bearer |ANTHROPIC|sk-/i);
});
