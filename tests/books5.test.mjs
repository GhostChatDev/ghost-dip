// Review points: two replays at once keep their own AI cost; an old AI answer does not keep the desk in AI mode;
// the shadow book starts from the paper book's own cash.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {makeSample} from '../sample-tape.mjs';
import {iterEvents} from '../record.mjs';
import {replayRun,shadowBook} from '../engine.mjs';
import {book} from '../strategy.mjs';
import {report} from '../desk.mjs';

const tmp=()=>fs.mkdtempSync(join(os.tmpdir(),'ghost-books5-'));
const mint='H'.repeat(40)+'pump';

test('V1. two replays started at once each keep their own AI cost',async()=>{
  const a=tmp(),b=tmp();
  await makeSample({dir:a,pass:true,cost:0.003});
  await makeSample({dir:b,pass:true,cost:0.009});
  const ea=[...iterEvents(a)],eb=[...iterEvents(b)];
  const [ra,rb]=await Promise.all([replayRun(ea,{sets:{default:{}},cash:55,books:true}),replayRun(eb,{sets:{default:{}},cash:55,books:true})]);
  assert.equal(ra.books.ai.aiCost,0.003);
  assert.equal(rb.books.ai.aiCost,0.009);
  assert.equal(ra.books.rules.aiCost,0);
  const again=await replayRun(ea,{sets:{default:{}},cash:55,books:true});
  assert.equal(again.books.ai.aiCost,0.003,'a later replay starts from zero');
});

test('V2. an old AI answer does not keep the desk in AI mode once the AI is switched off',()=>{
  const b=book(55),t=Date.now()-5000;
  b.log.push({time:t,mode:'paper',side:'buy',mint,qty:10,price:1,fee:0.1,reason:'x'},{time:t+1000,mode:'paper',side:'sell',mint,qty:10,price:2,fee:0.1,reason:'x'});
  b.cash=55+9.8;
  const old=[{at:t-1,mint,cost:0.002,pass:false}];
  const off=report(b,[],null,null,[],[],null,old,null,false);
  assert.equal(off.books.rules.closed,1,'the live book is the Rules book again');
  assert.equal(off.books.ai,null);
  const on=report(b,[],null,null,[],[],null,old,null,true);
  assert.equal(on.books.ai.closed,0,'with the AI on, the old WAIT still keeps the trade out of the AI book');
});

test('V3. the shadow book starts from the paper book\'s own cash, not from PAPER_USD',()=>{
  const paper=book(80);
  paper.pos={mint,cost:5,price:1,qty:5,time:Date.now()};
  paper.cash=75;
  const s=shadowBook(paper,123);
  assert.equal(s.cash,80);
  assert.equal(s.startCash,80);
  assert.equal(s.since,123);
  const live=book(80);
  const r=report(live,[],null,null,[],[],null,[{at:1,mint,cost:0.001,pass:true}],s,true);
  assert.equal(r.books.rules.cash,80);
  assert.equal(r.books.ai.cash,80,'both books begin with the same money');
});
