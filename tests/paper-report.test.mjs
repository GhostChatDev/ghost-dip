// The daily paper report, called with made-up journals. No network, no real state file, no real clock needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {paperReport,formatReport,readJournal} from '../paper-report.mjs';

const mint='Mint1111111111111111111111111111111111111';
const buy=(t,extra={})=>({time:t,mode:'paper',side:'buy',mint,qty:10,price:1,fee:0.1,reason:'entry',...extra});
const sell=(t,extra={})=>({time:t,mode:'paper',side:'sell',mint,qty:10,price:1.2,fee:0.1,reason:'profit',...extra});
const T=Date.UTC(2026,11,21,12,0,0);
const tmp=()=>fs.mkdtempSync(join(os.tmpdir(),'ghost-report-'));

test('1. a win and a loss are counted with both fees taken off',()=>{
  // win: 10 x 1.2 - 0.1 - (10 x 1 + 0.1) = 1.8   loss: 10 x 0.8 - 0.1 - 10.1 = -2.2
  const r=paperReport([buy(T),sell(T+1000),buy(T+2000),sell(T+3000,{price:0.8,reason:'stop'})]);
  assert.equal(r.total.closes,2);
  assert.equal(r.total.wins,1);
  assert.equal(r.total.losses,1);
  assert.equal(r.total.net,-0.4);
  assert.equal(r.total.fees,0.4);
  assert.deepEqual(r.problems,[]);
  assert.equal(r.open,false);
});
test('2. each close goes to the exit reason of its sell',()=>{
  const r=paperReport([buy(T),sell(T+1),buy(T+2),sell(T+3,{reason:'stop',price:0.9}),
    buy(T+4),sell(T+5,{reason:'stop',price:0.9}),buy(T+6),sell(T+7,{reason:'time',price:1})]);
  assert.deepEqual(r.byReason.map(g=>g.reason),['stop','profit','time']);
  assert.equal(r.byReason[0].closes,2);
  assert.equal(r.byReason[0].losses,2);
  assert.equal(r.byReason[1].wins,1);
  assert.equal(r.byReason[2].losses,1);
  assert.equal(r.byReason[2].net,-0.2);
  assert.equal(r.byReason[2].wins,0,'a close that costs more in fees than it gained is a loss, however small');
});
test('3. each close goes to the UTC day of its sell, oldest day first',()=>{
  const late=Date.UTC(2026,11,21,23,59,0),next=Date.UTC(2026,11,22,0,1,0);
  const r=paperReport([buy(late),sell(next),buy(late),sell(late,{reason:'time',price:1.05}),buy(next),sell(next+1000,{reason:'time',price:1.05})]);
  assert.deepEqual(r.byDay.map(g=>g.day),['2026-12-21','2026-12-22']);
  assert.equal(r.byDay[0].closes,1,'the sell at 00:01 belongs to the next day, not the day of its buy');
  assert.equal(r.byDay[1].closes,2);
  assert.equal(r.total.closes,3);
});
test('4. a sell with no open buy is a problem and never a closed trade',()=>{
  const r=paperReport([sell(T)]);
  assert.equal(r.total.closes,0);
  assert.equal(r.problems.length,1);
  assert.match(r.problems[0],/a sell with no open buy/);
  assert.match(formatReport(r),/No closed paper trades yet/);
  assert.match(formatReport(r),/Problem: line 1/);
});
test('5. a buy while a position is open is a problem; the first position stays the one that is paired',()=>{
  const r=paperReport([buy(T),buy(T+1,{price:5}),sell(T+2,{price:1.2})]);
  assert.equal(r.problems.length,1);
  assert.match(r.problems[0],/already open/);
  assert.equal(r.total.closes,1);
  assert.equal(r.total.net,1.8,'the close is judged against the first buy, as the paper book is');
});
test('6. a broken line is a problem, and a later sell is not paired with it',()=>{
  const bad=buy(T);delete bad.fee;
  const r=paperReport([bad,sell(T+1)]);
  assert.equal(r.total.closes,0);
  assert.equal(r.problems.length,2);
  assert.match(r.problems[0],/not a full journal line/);
  assert.match(r.problems[1],/a sell with no open buy/);
});
test('7. real SOL and USDC bot rows are ignored and counted, never mixed into the paper numbers',()=>{
  const bot={time:T+5,mode:'bot',side:'sell',mint,qty:10,usdc:12,pnl:5,fee:0.01,reason:'profit',signature:'S'.repeat(80)};
  const real={time:T+6,mode:'live',side:'sell',mint,qty:10,price:2,fee:0,reason:'profit'};
  const r=paperReport([buy(T),sell(T+1),bot,real]);
  assert.equal(r.total.closes,1);
  assert.equal(r.total.net,1.8);
  assert.equal(r.ignored,2);
  assert.match(formatReport(r),/2 ignored/);
});
test('8. an open buy is not a closed trade',()=>{
  const r=paperReport([buy(T),sell(T+1),buy(T+2)]);
  assert.equal(r.total.closes,1);
  assert.equal(r.open,true);
  assert.match(formatReport(r),/A buy is still open/);
});
test('9. an empty journal, a missing journal and a non-list journal say so, with no invented numbers',()=>{
  assert.equal(paperReport([]).total.closes,0);
  assert.equal(paperReport(null).total.closes,0);
  assert.equal(paperReport('nope').ignored,0);
  assert.match(formatReport(paperReport([])),/No closed paper trades yet/);
  assert.match(formatReport(paperReport(null)),/No closed paper trades yet/);
});
test('10. the report never changes the journal it reads',()=>{
  const log=[buy(T),sell(T+1)];
  const before=JSON.stringify(log);
  paperReport(log);
  assert.equal(JSON.stringify(log),before);
});
test('11. the printed report shows reasons and days with money after fees',()=>{
  const text=formatReport(paperReport([buy(T),sell(T+1),buy(T+2),sell(T+3,{reason:'stop',price:0.8})]));
  assert.match(text,/All: closes 2 · wins 1 · losses 1 · net after fees -\$0\.40 · fees \+\$0\.40/);
  assert.match(text,/By exit reason:\n {2}profit: closes 1 · wins 1 · losses 0 · net after fees \+\$1\.80/);
  assert.match(text,/ {2}stop: closes 1 · wins 0 · losses 1 · net after fees -\$2\.20/);
  assert.match(text,/By UTC day:\n {2}2026-12-21: closes 2/);
  assert.ok(!text.includes(mint),'the report prints no coin address');
});
test('12. readJournal reads only paper.log from the file it is given',()=>{
  const dir=tmp(),file=join(dir,'state.json');
  fs.writeFileSync(file,JSON.stringify({paper:{log:[buy(T),sell(T+1)]},bot:{log:[{mode:'bot',side:'sell',mint,usdc:9}]},ai:{log:[]}}));
  assert.equal(readJournal(file).log.length,2);
  assert.match(readJournal(join(dir,'missing.json')).error,/No saved state/);
  fs.writeFileSync(file,'{not json');
  assert.match(readJournal(file).error,/not valid JSON/);
  fs.writeFileSync(file,JSON.stringify({paper:{}}));
  assert.match(readJournal(file).error,/no paper journal/);
});
test('14. a sell of another coin than the open buy is a problem, never a closed trade',()=>{
  const other='B'.repeat(44);
  const r=paperReport([buy(T),sell(T+1,{mint:other,price:2})]);
  assert.equal(r.total.closes,0);assert.equal(r.total.net,0);assert.equal(r.total.fees,0);
  assert.deepEqual(r.byReason,[]);assert.deepEqual(r.byDay,[]);assert.equal(r.open,false);
  assert.equal(r.problems.length,1);
  assert.match(r.problems[0],/different coin than the open buy/);
  assert.match(formatReport(r),/Problem: line 2: the sell is for a different coin/);
});
test('15. a sell of another size than the open buy is a problem: no half position is booked as a loss',()=>{
  // The paper book always sells the whole position. Half a position, then the rest, must not show 2 closes.
  const r=paperReport([buy(T),sell(T+1,{qty:5,price:1.2}),sell(T+2,{qty:5,price:1.2})]);
  assert.equal(r.total.closes,0);assert.equal(r.total.net,0);assert.equal(r.total.losses,0);
  assert.equal(r.problems.length,2);
  assert.match(r.problems[0],/sell size does not match the open buy/);
  assert.match(r.problems[1],/a sell with no open buy/);
});
test('16. a row whose time is a date string says which field is wrong',()=>{
  const r=paperReport([buy(T,{time:'2026-12-21T12:00:00.000Z'}),sell(T+1,{time:'2026-12-21T12:00:05.000Z'})]);
  assert.equal(r.total.closes,0);
  assert.equal(r.problems.length,2);
  assert.match(r.problems[0],/not a full journal line \(time is a string, not a number of milliseconds\)/);
  assert.match(r.problems[1],/time is a string/);
  const p=paperReport([buy(T,{mint:''})]);
  assert.match(p.problems[0],/the coin \(mint\) is missing/);
});
test('13. the command prints the report for a saved state and fails cleanly when there is none',()=>{
  const dir=tmp(),file=join(dir,'state.json');
  // A journal that also holds a bot row: it must be ignored, counted, and never printed.
  fs.writeFileSync(file,JSON.stringify({paper:{log:[buy(T),sell(T+1),{mode:'bot',side:'buy',mint,qty:10,usdc:1,fee:0.01,reason:'entry',time:T+2,signature:'S'.repeat(80)}]},
    bot:{log:[{mode:'bot',side:'sell',mint,usdc:9,signature:'T'.repeat(80)}],pos:null},ai:{log:[]}}));
  const out=execFileSync(process.execPath,['paper-report.mjs','--file',file],{encoding:'utf8'});
  assert.match(out,/All: closes 1 · wins 1 · losses 0 · net after fees \+\$1\.80/);
  assert.match(out,/1 ignored/);
  assert.doesNotMatch(out,/S{10}|Mint111/,'no bot signature, no coin address');
  const missing=join(dir,'none.json');
  assert.throws(()=>execFileSync(process.execPath,['paper-report.mjs','--file',missing],{encoding:'utf8',stdio:'pipe'}),e=>{
    assert.equal(e.status,1);
    assert.match(e.stderr,/No saved state/);
    return true;
  });
});
