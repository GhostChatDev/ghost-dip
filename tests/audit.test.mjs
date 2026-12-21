import test from 'node:test';
import assert from 'node:assert/strict';
import {audit,auditLine} from '../audit.mjs';

const mint='Mint1111111111111111111111111111111111111';
const buy=(t,extra={})=>({time:t,mode:'paper',side:'buy',mint,qty:10,price:1,fee:0.02,reason:'entry',...extra});
const sell=(t,extra={})=>({time:t,mode:'paper',side:'sell',mint,qty:10,price:1.2,fee:0.02,reason:'profit',...extra});

test('1. a clean journal with a closed trade passes',()=>{
  const a=audit([buy(1),sell(2)]);
  assert.equal(a.ok,true);
  assert.equal(a.problems.length,0);
  assert.match(auditLine(a),/^Audit: clean \(2 lines/);
});

test('2. no journal yet shows a dash, not a fake clean',()=>{
  const a=audit([]);
  assert.equal(a.ok,true);
  assert.equal(auditLine(a),'Audit: - (no journal yet)');
  assert.equal(auditLine(null),'Audit: -');
});

test('3. a close with no full journal line is refused (if it is not logged, it did not happen)',()=>{
  const bad=sell(2);delete bad.reason;
  const a=audit([buy(1),bad]);
  assert.equal(a.ok,false);
  assert.equal(a.problems.length,1);
  assert.match(a.problems[0].why,/full journal line/);
  assert.equal(a.problems[0].line,2);
});

test('4. a sell with no open buy is a problem',()=>{
  const a=audit([sell(1)]);
  assert.equal(a.ok,false);
  assert.match(a.problems[0].why,/no open buy/);
});

test('5. two buys in a row is a problem',()=>{
  const a=audit([buy(1),buy(2)]);
  assert.equal(a.ok,false);
  assert.match(a.problems[0].why,/already open/);
});

test('6. a sell of a different coin or a different size is a problem',()=>{
  const other=audit([buy(1),sell(2,{mint:'Other111111111111111111111111111111111111'})]);
  assert.match(other.problems[0].why,/different coin/);
  const size=audit([buy(1),sell(2,{qty:9})]);
  assert.match(size.problems[0].why,/size does not match/);
});

test('7. time going backwards is a problem',()=>{
  const a=audit([buy(5),sell(3)]);
  assert.equal(a.ok,false);
  assert.match(a.problems[0].why,/backwards/);
});

test('8. the open position must match the journal',()=>{
  const open=audit([buy(1)],null);
  assert.match(open.problems[0].why,/no position is open/);
  const flat=audit([],{mint,qty:10,price:1});
  assert.match(flat.problems[0].why,/no open buy/);
  const mismatch=audit([buy(1)],{mint,qty:9,price:1});
  assert.match(mismatch.problems[0].why,/does not match/);
  const good=audit([buy(1)],{mint,qty:10,price:1});
  assert.equal(good.ok,true);
});

test('9. a real fill in the same journal is ignored (the auditor reads the paper book only)',()=>{
  const real={time:3,mode:'live',side:'buy',mint,qty:1,price:1,fee:0,reason:'live'};
  const a=audit([buy(1),sell(2),real]);
  assert.equal(a.ok,true);
});

test('11. a real position is never judged against the paper journal',()=>{
  // In real mode the desk passes the live book. A real position with a flat paper book is not a problem.
  const real={mode:'live',log:[{time:1,mode:'live',side:'buy',mint,qty:1,price:1,fee:0,reason:'live'}],pos:{mint,qty:1,price:1},paperLog:[]};
  const a=audit(real.mode==='live'?(real.paperLog??[]):real.log,real.mode==='live'?null:real.pos);
  assert.equal(a.ok,true);
  assert.equal(auditLine(a),'Audit: - (no journal yet)');
});

test('10. mutating the journal after the audit does not change the result (the auditor never edits)',()=>{
  const log=[buy(1),sell(2)];
  const before=JSON.stringify(log);
  const a=audit(log);
  assert.equal(JSON.stringify(log),before);
  assert.equal(a.ok,true);
  log[1].qty=7;
  assert.equal(audit(log).ok,false,'a mutated journal must fail');
});

test('11. a real position is never judged against the paper journal',()=>{
  // In real mode the desk passes the live book. A real position with a flat paper book is not a problem.
  const real={mode:'live',log:[{time:1,mode:'live',side:'buy',mint,qty:1,price:1,fee:0,reason:'live'}],pos:{mint,qty:1,price:1},paperLog:[]};
  const a=audit(real.mode==='live'?(real.paperLog??[]):real.log,real.mode==='live'?null:real.pos);
  assert.equal(a.ok,true);
  assert.equal(auditLine(a),'Audit: - (no journal yet)');
});
