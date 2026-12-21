// Review points: scans with no AI answer follow the live book; the real five-step pipeline rows work on the desk;
// the shadow book and the quote sharing are RUN, not read as text.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {createRecorder,iterEvents} from '../record.mjs';
import {createFeed} from '../feed.mjs';
import {tapFeed,installClock,scanPaper,scanBoth,exitFromTrade,replayRun} from '../engine.mjs';
import {pipeline} from '../roles.mjs';
import {book} from '../strategy.mjs';
import {report} from '../desk.mjs';

const mint='J'.repeat(40)+'pump';
const W='ABCDEFGHJKLMNPQRSTUV',T0=Date.UTC(2026,11,21,12,0,0),CASH=55;
const ok=body=>({ok:true,json:async()=>body});
const word=w=>ok({usage:{cost:0.001,prompt_tokens:20,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:w}}]});
const q={mint,name:'Coin',cap:10000,buys:30,sells:5,change:10,volume:900};

test('W1. after the AI answered once, scans where the AI was not asked follow the live book (not "the AI said no")',async()=>{
  const dir=fs.mkdtempSync(join(os.tmpdir(),'ghost-books6-'));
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
      // The AI answers once, early, about ANOTHER coin. Every later scan has an empty AI list: the AI was not asked about this coin.
      await scanPaper({rec,b,feed,dex:[],feedUp:true,running:()=>true,ai:i===2?[{mint:'K'.repeat(44),cost:0.002,pass:false}]:[]});
    }
    const events=[...iterEvents(dir)];
    assert.ok(events.some(e=>e.data?.ai?.length>0),'the tape holds one AI answer');
    const out=await replayRun(events,{sets:{default:{}},cash:CASH,books:true});
    const buys=x=>x.book.log.filter(f=>f.side==='buy').length;
    assert.equal(buys(out.books.rules),1);
    assert.equal(buys(out.books.ai),1,'the AI book buys on the scans the AI was not asked, like the live book did');
  }finally{clock.restore();}
});

test('W2. the real five-step pipeline rows: a full pass ends on a pass row, a stop at risk ends on a no row, and the desk follows',async()=>{
  const yes={spent:0,log:[]};
  const words=['CLEAR','BUY','OK','GO','ARMED'];let i=0;
  const r1=await pipeline(yes,q,'key',()=>{},async()=>word(words[i++]));
  assert.equal(r1.pass,true);
  assert.equal(yes.log.length,5);assert.ok(yes.log.every(x=>x.pass===true&&typeof x.at==='number'&&x.mint===mint),'every row has pass, at and mint');
  const no={spent:0,log:[]};i=0;
  const w2=['CLEAR','BUY','NO'];
  const r2=await pipeline(no,q,'key',()=>{},async()=>word(w2[i++]));
  assert.equal(r2.pass,false);
  assert.equal(no.log.at(-1).pass,false,'the last row of a stopped review is a no');
  const b=book(55),t=Date.now()+50;
  b.log.push({time:t,mode:'paper',side:'buy',mint,qty:10,price:1,fee:0.1,reason:'x'},{time:t+1000,mode:'paper',side:'sell',mint,qty:10,price:2,fee:0.1,reason:'x'});
  b.cash=55+9.8;
  const a=report(b,[],null,null,[],[],null,yes.log,null,true);
  assert.equal(a.books.ai.closed,1,'a full pass: the AI book counts the trade');
  assert.ok(Math.abs(a.books.ai.aiCost-0.005)<1e-9,'all five real costs');
  assert.equal(report(b,[],null,null,[],[],null,no.log,null,true).books.ai.closed,0);
});

test('W3. scanBoth runs the shadow book: it buys when the AI blocks, and a failed paper quote does not fail it',async()=>{
  const clock=installClock(T0);
  try{
    const feed=createFeed(),paper=book(CASH),shadow=book(CASH);
    feed.setSolUsd(100);
    let calls=0;
    const quotesFor=(c,usd)=>{calls++;return calls===1?null:{buy:{price:c.price},sell:{price:c.price}};}; // the first quote fails
    let firstPaper=null,firstShadow=null;
    for(let i=0;i<24;i++){
      clock.set(T0+i*1000);
      const price=i<20?1e-7*(1+0.004*i):4e-7;
      feed.ingest({sig:'sig'+i+'x'.repeat(40),mint,wallet:'W'.repeat(43)+W[i%20],side:'buy',sol:1,tokens:1/price,price,time:Date.now()});
      clock.set(T0+i*1000+500);
      await scanBoth({b:paper,feed,dex:[],feedUp:true,running:()=>true,quotesFor,shadow});
      if(!firstPaper&&paper.log.length)firstPaper=i;
      if(!firstShadow&&shadow.log.length)firstShadow=i;
    }
    assert.ok(firstShadow!==null,'the shadow book bought');
    assert.ok(firstPaper===null||firstShadow<firstPaper,'the paper book failed its quote and lost that scan; the shadow book asked for its own and bought');
    assert.ok(calls>=2);
    // A blocking review keeps the paper book out; the shadow book has no review and still buys.
    const p2=book(CASH),s2=book(CASH),f2=createFeed();f2.setSolUsd(100);
    for(let i=0;i<24;i++){
      clock.set(T0+i*1000);
      const price=i<20?1e-7*(1+0.004*i):4e-7;
      f2.ingest({sig:'sg'+i+'x'.repeat(40),mint,wallet:'W'.repeat(43)+W[i%20],side:'buy',sol:1,tokens:1/price,price,time:Date.now()});
      clock.set(T0+i*1000+500);
      await scanBoth({b:p2,feed:f2,dex:[],feedUp:true,running:()=>true,approve:async()=>false,shadow:s2});
    }
    assert.equal(p2.log.length,0,'the AI blocked every entry');
    assert.ok(s2.log.length>=1,'the rules-only shadow book still traded');
  }finally{clock.restore();}
});
