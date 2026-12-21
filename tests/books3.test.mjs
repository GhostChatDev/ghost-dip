// Review points: the desk shows two real books when the AI is on, no fake AI book when it is off,
// and a tape whose scans all carry an empty AI list (AI never ran) does not read as "the AI said no".
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {createRecorder,iterEvents} from '../record.mjs';
import {createFeed} from '../feed.mjs';
import {tapFeed,installClock,scanPaper,exitFromTrade,replayRun,formatReplay} from '../engine.mjs';
import {book} from '../strategy.mjs';
import {report} from '../desk.mjs';

const mint='E'.repeat(40)+'pump',other='F'.repeat(40)+'pump';
const W='ABCDEFGHJKLMNPQRSTUV',T0=Date.UTC(2026,11,21,12,0,0),CASH=55;

// The live loop always passes its AI log, even with the AI off: the log is just empty.
async function tape(aiLog){
  const dir=fs.mkdtempSync(join(os.tmpdir(),'ghost-books3-'));
  const clock=installClock(T0);
  try{
    const rec=createRecorder({dir,now:()=>Date.now()});
    const feed=createFeed(),b=book(CASH);
    tapFeed(feed,(t,d)=>rec.record(t,d));
    rec.record('run',{running:true});feed.setSolUsd(100);
    for(let i=0;i<24;i++){
      clock.set(T0+i*1000);
      const price=i<20?1e-7*(1+0.004*i):4e-7;
      if(feed.ingest({sig:'sig'+i+'x'.repeat(40),mint,wallet:'W'.repeat(43)+W[i%20],side:'buy',sol:1,tokens:1/price,price,time:Date.now()})&&b.pos?.mint===mint)await exitFromTrade(b,feed,mint,()=>true);
      clock.set(T0+i*1000+500);
      await scanPaper({rec,b,feed,dex:[],feedUp:true,running:()=>true,aiLog});
    }
    return [...iterEvents(dir)];
  }finally{clock.restore();}
}

test('T1. a tape where every scan has an empty AI list gives both books the same trades and says the AI never ran',async()=>{
  const events=await tape([]);
  assert.ok(events.some(e=>e.type==='tick'&&Array.isArray(e.data.ai)&&e.data.ai.length===0),'the live loop records an empty list');
  const out=await replayRun(events,{sets:{default:{}},cash:CASH,books:true});
  const buys=b=>b.log.filter(f=>f.side==='buy').length;
  assert.equal(buys(out.books.rules.book),1);
  assert.equal(buys(out.books.ai.book),buys(out.books.rules.book),'no AI answer anywhere: the AI book is not told no');
  assert.match(formatReplay(out),/WARNING: this recording holds no AI answers/);
});

test('T2. desk, AI off: the live book is the Rules book and there is no AI book with 0 trades',()=>{
  const b=book(55),t=Date.now()-5000;
  b.log.push({time:t,mode:'paper',side:'buy',mint,qty:10,price:1,fee:0.1,reason:'x'},{time:t+1000,mode:'paper',side:'sell',mint,qty:10,price:2,fee:0.1,reason:'x'});
  b.cash=55+9.8-10.1+10;
  const r=report(b,[],null,null,[],[],null,[]);
  assert.equal(r.books.rules.closed,1);
  assert.equal(r.books.ai,null);
});

test('T3. desk, AI on: two real books side by side, the rules-only one from its own shadow book',()=>{
  const live=book(55),shadow=book(55),t=Date.now()-9000;
  const fill=(bk,side,m,time,price)=>bk.log.push({time,mode:'paper',side,mint:m,qty:10,price,fee:0.1,reason:'x'});
  // Rules wanted two trades: a win on one coin, a loss on another. The AI approved only the win.
  fill(shadow,'buy',mint,t,1);fill(shadow,'sell',mint,t+1000,2);fill(shadow,'buy',other,t+2000,1);fill(shadow,'sell',other,t+3000,0.5);
  fill(live,'buy',mint,t,1);fill(live,'sell',mint,t+1000,2);
  live.cash=55+9.8;shadow.cash=55+9.8-5.1;
  const aiLog=[{at:t-1,mint,cost:0.002,pass:true},{at:t+1999,mint:other,cost:0.002,pass:false}];
  const r=report(live,[],null,null,[],[],null,aiLog,shadow);
  assert.equal(r.books.rules.closed,2,'the rules book shows the trade the AI blocked');
  assert.equal(r.books.ai.closed,1);
  assert.ok(r.books.rules.net<r.books.ai.net,'the loss the AI avoided shows');
  assert.ok(Math.abs(r.books.ai.aiCost-0.004)<1e-9);
  assert.equal(r.books.rules.aiCost,0);
  assert.equal(report(live,[],null,null,[],[],null,aiLog,null).books.rules,null,'no shadow book (old state): the desk says nothing instead of guessing');
});
