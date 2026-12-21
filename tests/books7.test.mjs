// Review points: the desk's AI book follows the live (AI-gated) book; the Rules book ignores blocks that left no answer row;
// the real runner is RUN (child process, throwaway HOME) and gives an old saved state its rules-only book.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRecorder,iterEvents} from '../record.mjs';
import {createFeed} from '../feed.mjs';
import {tapFeed,installClock,scanPaper,replayRun} from '../engine.mjs';
import {book} from '../strategy.mjs';
import {report} from '../desk.mjs';

const mint='M'.repeat(40)+'pump';
const W='ABCDEFGHJKLMNPQRSTUV',T0=Date.UTC(2026,11,21,12,0,0),CASH=55;

function closed(b,t){
  b.log.push({time:t,mode:'paper',side:'buy',mint,qty:10,price:1,fee:0.1,reason:'x'},{time:t+1000,mode:'paper',side:'sell',mint,qty:10,price:2,fee:0.1,reason:'x'});
  b.cash=CASH+9.8;
}

test('X1. desk: a buy the AI was not asked about (no answer, or an answer hours old) stays in Rules+AI, like the balance shows',()=>{
  const t=Date.now()-5000,b=book(CASH);closed(b,t);
  const none=report(b,[],null,null,[],[],null,[{at:t-1,mint:'K'.repeat(44),cost:0.001,pass:true}],null,true);
  assert.equal(none.books.ai.closed,1,'no answer on this coin: the live book bought, so the AI book has it');
  const old=report(b,[],null,null,[],[],null,[{at:t-3*3600000,mint,cost:0.001,pass:false}],null,true);
  assert.equal(old.books.ai.closed,1,'a "no" from hours ago does not hold a later trade out');
  const fresh=report(b,[],null,null,[],[],null,[{at:t-1,mint,cost:0.001,pass:false}],null,true);
  assert.equal(fresh.books.ai.closed,0,'a fresh "no" on the coin still keeps it out');
  const live=report(b,[],null,null,[],[],null,[{at:t-1,mint:'K'.repeat(44),cost:0.001,pass:true}],null,true);
  assert.equal(live.closed,1);
  assert.equal(live.books.ai.closed,live.closed,'AI book and the balance above it agree');
});

test('X2. replay: a block with no AI answer row (allowance used up) does not hold the Rules book back',async()=>{
  const dir=fs.mkdtempSync(join(os.tmpdir(),'ghost-books7-'));
  const clock=installClock(T0);
  try{
    const rec=createRecorder({dir,now:()=>Date.now()});
    const feed=createFeed(),b=book(CASH);
    tapFeed(feed,(t,d)=>rec.record(t,d));
    rec.record('run',{running:true});feed.setSolUsd(100);
    for(let i=0;i<24;i++){
      clock.set(T0+i*1000);
      const price=i<20?1e-7*(1+0.004*i):4e-7;
      feed.ingest({sig:'sig'+i+'x'.repeat(40),mint,wallet:'W'.repeat(43)+W[i%20],side:'buy',sol:1,tokens:1/price,price,time:Date.now()});
      clock.set(T0+i*1000+500);
      // The review refuses every entry and writes no answer row for this coin; one answer exists for another coin.
      await scanPaper({rec,b,feed,dex:[],feedUp:true,running:()=>true,approve:async()=>false,ai:i===2?[{mint:'K'.repeat(44),cost:0.002,pass:false}]:[]});
    }
    const events=[...iterEvents(dir)];
    assert.ok(events.some(e=>e.data?.blocked?.includes(mint)),'the tape holds blocks for the coin');
    const out=await replayRun(events,{sets:{default:{}},cash:CASH,books:true});
    const buys=x=>x.book.log.filter(f=>f.side==='buy').length;
    assert.equal(buys(out.books.rules),1,'rules only buys: the AI gate was the only thing that blocked it');
    assert.equal(buys(out.books.ai),0,'the AI book follows the recorded block');
  }finally{clock.restore();}
});

test('X3. the real runner, run for real: an old state.json (no rules book) gets one, nothing else is lost',()=>{
  const home=fs.mkdtempSync(join(os.tmpdir(),'ghost-home-'));
  const dir=join(home,'.ghost-pump');fs.mkdirSync(dir,{recursive:true});
  const old={paper:book(77),live:book(0),ai:{spent:0.02,pending:null,log:[]}};
  fs.writeFileSync(join(dir,'state.json'),JSON.stringify(old));
  const p=spawnSync('node',['runner.mjs'],{input:'quit\n',encoding:'utf8',timeout:20000,
    env:{PATH:process.env.PATH,HOME:home,USERPROFILE:home,GHOST_FEED:'off',GHOST_RECORD:'off'}});
  assert.equal(p.status,0,p.stderr);
  const s=JSON.parse(fs.readFileSync(join(dir,'state.json'),'utf8'));
  assert.ok(s.rules,'the old state now has a rules-only shadow book');
  assert.equal(s.rules.startCash,77,'it starts from the paper book\'s own cash');
  assert.equal(s.paper.cash,77);
  assert.equal(s.ai.spent,0.02);
});
