// The table on the desk: one row per paper book, so the owner can compare the exits. It only shows; nothing reads it back.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {book,RULES} from '../strategy.mjs';
import {report} from '../desk.mjs';
import {booksTable,testBooks,TEST_BOOKS} from '../testbooks.mjs';

import {WIDE} from '../bigrules.mjs';
const T0=Date.UTC(2026,11,20,12),mint='A'.repeat(40);
const trade=(at,from,to)=>[{time:at,mode:'paper',side:'buy',mint,qty:1000,price:from,fee:0.1,reason:'x'},{time:at+60000,mode:'paper',side:'sell',mint,qty:1000,price:to,fee:0.1,reason:'x'}];
function state(){
  const s={paper:book(55),ai:{total:0.5}};testBooks(s,0.5);s.tests.since=T0;s.ai.total=0.75; // 25 cents of AI since the start
  s.paper.log=[...trade(T0-120000,0.005,0.009),...trade(T0+1000,0.005,0.006)];             // the first one is from before the start
  s.tests.books['+30/-10'].log=[...trade(T0+1000,0.005,0.0065),...trade(T0+200000,0.005,0.0045),...trade(T0+400000,0.005,0.0042),...trade(T0+600000,0.005,0.0051)];
  s.tests.books['+40/-12'].log=trade(T0+1000,0.005,0.006).slice(0,1);                      // still open
  return s;
}
test('B1. trades, wins, profit after fees and AI cost, worst drop: counted from the day all books began',()=>{
  const t=booksTable(state(),0.75);
  assert.equal(t.since,T0);assert.equal(t.aiCost,0.25);
  assert.deepEqual(t.rows,[
    {name:'+15/-8',main:true,closed:1,wins:1,net:0.8,netAfterAi:0.55,drop:0},
    {name:'+30/-10',main:false,closed:4,wins:1,net:-0.5,netAfterAi:-0.75,drop:1.8},
    {name:'+40/-12',main:false,closed:0,wins:0,net:0,netAfterAi:-0.25,drop:0},
    {name:'+80/-20',main:false,closed:0,wins:0,net:0,netAfterAi:-0.25,drop:0}]);
});
test('B2. the numbers agree with the rest of the desk',()=>{
  const s=state();s.tests.since=0;const row=booksTable(s,0.5).rows[0],r=report(s.paper,[]);
  assert.deepEqual([row.closed,row.wins,row.net,row.drop],[r.closed,r.wins,Number(r.realized.toFixed(6)),r.drawdown]);
  const b=book(55);b.log=s.tests.books['+30/-10'].log;s.paper=b;
  assert.ok(Math.abs(booksTable(s,0.5).rows[0].drop-report(b,[]).drawdown)<1e-6);
});
test('B3. the +15/-8 row shows the settings the paper book really runs on, and making the table changes nothing',()=>{
  const s=state(),before=JSON.stringify([s,RULES,TEST_BOOKS]);
  assert.equal(booksTable(s,0.75).rows[0].name,'+'+WIDE.takeProfitPct+'/-'+WIDE.stopLossPct);
  assert.equal(JSON.stringify([s,RULES,TEST_BOOKS]),before);
});
test('B4. the worker builds the table from its saved paper books, and no code sets a rule from it',()=>{
  const src=fs.readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');
  assert.match(src,/testBooks:booksTable\(state,aiTotal\(state\.ai\)\)/);
  for(const f of fs.readdirSync(new URL('..',import.meta.url)).filter(f=>f.endsWith('.mjs'))){
    const code=fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
    assert.doesNotMatch(code,/\bRULES\.\w+\s*=[^=]|Object\.assign\((RULES|TEST_BOOKS)/,f+' never writes a rule');
  }
});
