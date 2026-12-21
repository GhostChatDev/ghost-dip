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

test('8. the open position must match the journal, and the desk must say so',()=>{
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

test('10. mutating the journal after the audit does not change the result (the auditor never edits)',()=>{
  const log=[buy(1),sell(2)];
  const before=JSON.stringify(log);
  const a=audit(log);
  assert.equal(JSON.stringify(log),before);
  assert.equal(a.ok,true);
  log[1].qty=7;
  assert.equal(audit(log).ok,false,'a mutated journal must fail');
});

test('11. the desk itself ignores a real position and keeps the paper book',async()=>{
  const {report}=await import('../desk.mjs');
  const live={mode:'live',log:[buy(1,{mode:'live'})],pos:{mint,qty:10,price:1},cash:0,day:'',daily:0,paperLog:[],paperPos:null};
  const flat=report(live,[]);
  assert.equal(flat.auditOk,false,'no paper journal is not a pass');
  assert.match(flat.audit,/no journal yet/);
  const open=report({...live,paperLog:[buy(1)],paperPos:{mint,qty:10,price:1}},[]);
  assert.equal(open.auditOk,true,'an open paper trade must not be reported as a problem in real mode');
  assert.match(open.audit,/clean/);
});

test('12. one bad line is one problem, and the check stops there',()=>{
  const bad=buy(1);delete bad.reason;
  const a=audit([bad,sell(2)],null);
  assert.equal(a.problems.length,1,'one fault, one problem');
  assert.match(a.problems[0].why,/full journal line/);
});

test('13. the desk audits the paper book in real mode, and green means a real check',async()=>{
  const {report}=await import('../desk.mjs');
  const live={mode:'live',log:[buy(1,{mode:'live'})],pos:{mint,qty:10,price:1},cash:0,day:'',daily:0,
    paperLog:[buy(1)],paperPos:{mint,qty:10,price:1}};
  const r=report(live,[]);
  assert.equal(r.auditOk,true);
  assert.match(r.audit,/clean/);
  const broken={...live,paperPos:null};
  const bad=report(broken,[]);
  assert.equal(bad.auditOk,false);
  assert.match(bad.audit,/no position is open/);
  const fresh=report({mode:'paper',log:[],pos:null,cash:55,day:'',daily:0},[]);
  assert.equal(fresh.auditOk,false,'no journal yet is not a pass');
});

test('14. a buy and a sell the bot really writes both pass the audit',async()=>{
  const {book,step}=await import('../strategy.mjs');
  const mintA='MintA111111111111111111111111111111111111';
  const b=book(55);
  const row={mint:mintA,price:1,cap:10000,native:0.01,at:Date.now(),buys:20,sells:2,change:10,volume:1000};
  b.seen[mintA]={price:0.9,at:Date.now()};
  const bought=await step(b,[row],async()=>true,async()=>row,()=>true);
  assert.equal(bought.startsWith('Buy'),true,'the real entry path must buy');
  const held=audit(b.log,b.pos);
  assert.equal(held.ok,true,'a buy the bot wrote, with its position, must pass');
  const sold=await step(b,[{...row,price:0.8,cap:40000}],async()=>true,async()=>row,()=>true);
  assert.equal(sold.startsWith('Sell'),true,'the real exit path must sell the whole position');
  const flat=audit(b.log,b.pos);
  assert.equal(flat.ok,true,'a real buy and its whole-position sell must pass');
  for(const line of b.log){
    assert.equal(line.mode,'paper');
    assert.equal(typeof line.time,'number');
    assert.equal(typeof line.reason,'string');
    assert.equal(line.reason.length>0,true);
  }
});
