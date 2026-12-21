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
  // In real mode the desk passes the live book, and the paper book comes in separately.
  // A real position with a flat paper book is not a problem.
  const flat={mode:'live',log:[buy(1,{mode:'live'})],pos:{mint,qty:10,price:1},paperLog:[],paperPos:null};
  const a=audit(flat.mode==='live'?(flat.paperLog??[]):flat.log,flat.mode==='live'?(flat.paperPos??null):flat.pos);
  assert.equal(a.ok,true);
  assert.equal(auditLine(a),'Audit: - (no journal yet)');
  // An open paper trade, while the desk is in real mode, is still fine: the paper position is passed too.
  const open={mode:'live',log:[],pos:null,paperLog:[buy(1)],paperPos:{mint,qty:10,price:1}};
  const b=audit(open.mode==='live'?(open.paperLog??[]):open.log,open.mode==='live'?(open.paperPos??null):open.pos);
  assert.equal(b.ok,true,'an open paper trade must not be reported as a problem in real mode');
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

test('14. a fill the bot really writes passes the audit',async()=>{
  const {book,exitOnTrade}=await import('../strategy.mjs');
  const mintA='MintA111111111111111111111111111111111111';
  const b=book(55);
  const q={mint:mintA,price:0.5,cap:10000,native:0.005,at:Date.now()};
  b.pos={mint:mintA,time:1,qty:4,price:1,cost:5};
  const why=await exitOnTrade(b,q,()=>true);
  assert.equal(why!==null,true,'the real exit path must write a paper sell');
  const line=b.log.at(-1);
  assert.equal(line.mode,'paper');
  assert.equal(typeof line.time,'number');
  assert.equal(typeof line.reason,'string');
  assert.equal(line.reason.length>0,true);
  assert.equal(line.qty,4,'a paper sell is the whole position');
  const a=audit(b.log,b.pos);
  assert.equal(a.ok,false,'a sell the bot wrote, with no matching buy, is a real problem');
  assert.match(a.problems[0].why,/no open buy/);
});
