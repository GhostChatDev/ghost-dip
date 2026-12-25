// The paper account of the hosted desk is $100. An older account that began with $55 gets the difference once, as money paid in: never as profit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {paperMoney,portfolioView} from '../portfolio.mjs';
import {book,liveGate} from '../strategy.mjs';
import {report} from '../desk.mjs';
import {shadowBook} from '../engine.mjs';
import {testBooks} from '../testbooks.mjs';
const M='A'.repeat(44),now=Date.now(),trades=()=>[{time:now-9e5,mode:'paper',side:'buy',mint:M,qty:1000,price:.005,fee:.1,reason:'x'},{time:now-6e5,mode:'paper',side:'sell',mint:M,qty:1000,price:.007,fee:.1,reason:'y'}];
const state=()=>{const s={paper:{...book(55),log:trades(),cash:56.8},ai:{log:[],spent:0,total:0},history:[{t:now-9e5,cash:55,pos:0,total:55},{t:now-1000,cash:56.8,pos:0,total:56.8,bot:3}]};s.rules=shadowBook({cash:55,pos:null});testBooks(s,0);return s;};
test('M1. $45 is paid in once: the start is $100, and profit, trades and the real-money gate stay as they were',()=>{
  const s=state(),before=[report(s.paper,[]),liveGate(s.paper),portfolioView(s,'all',{now})];
  assert.equal(paperMoney(s,100),true);const r=report(s.paper,[]),v=portfolioView(s,'all',{now});
  assert.equal(Math.round(r.start*100),10000);assert.equal(Number(s.paper.cash.toFixed(6)),101.8);assert.equal(r.realized,before[0].realized);assert.deepEqual(liveGate(s.paper),before[1]);
  assert.equal(v.start,100);assert.equal(v.change,before[2].change,'the line shows no jump');assert.equal(s.history[1].bot,3,'the bot wallet is not touched');
  assert.equal(s.rules.cash,100);assert.equal(s.rules.startCash,100);for(const b of Object.values(s.tests.books))assert.equal(Math.round(b.cash*100),10180,'56.80 when it was made, and the same 45');
  assert.equal(paperMoney(s,100),false);assert.equal(Number(s.paper.cash.toFixed(6)),101.8,'not twice');
});
test('M2. an account that never had $55 at the start, or already has the amount, is left alone; a held coin counts',()=>{
  const s={paper:book(20),ai:{log:[]}};assert.equal(paperMoney(s,100),false);assert.equal(s.paper.cash,20);
  const h=state();h.paper={...book(55),cash:50,pos:{mint:M,time:now,qty:1000,price:.005,cost:5},log:[trades()[0]]};assert.equal(paperMoney(h,100),true);assert.equal(h.paper.cash,95);assert.equal(h.paper.pos.cost,5);
  assert.equal(paperMoney({paper:book(100),ai:{log:[]}},100),false);
});
test('M3. the real hosted worker: a saved $55 account shows the 10 SOL ($610) after the start, and a restart adds nothing more',async t=>{
  const {spawn}=await import('node:child_process'),{mkdtempSync,rmSync,writeFileSync}=await import('node:fs'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
  const dir=mkdtempSync(join(tmpdir(),'gd-money-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));writeFileSync(join(dir,'state.json'),JSON.stringify({paper:book(55),live:book(0),ai:{spent:0,pending:null,log:[]}}));
  const KEY='test-admin-key-0123456789abcdef'; // made up
  for(let i=0;i<2;i++){
    const child=spawn(process.execPath,['--import','data:text/javascript,globalThis.fetch=async()=>{throw Error("no network in this test")}','runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_LOCK_FILE:join(dir,'l.lock'),GHOST_DATA_DIR:dir,PORT:'0',GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_AUTOSTART:'on',GHOST_ADMIN_KEY:KEY}});
    t.after(()=>child.kill('SIGKILL'));let out='';const port=await new Promise((ok,no)=>{const x=setTimeout(()=>no(Error(out)),10000);child.stdout.on('data',d=>{out+=d;const m=/Hosted desk on port (\d+)/.exec(out);if(m){clearTimeout(x);ok(m[1]);}});});
    const s=await (await fetch('http://127.0.0.1:'+port+'/status',{method:'POST',headers:{authorization:'Bearer '+KEY}})).json();assert.equal(s.cash,610);assert.equal(s.start,610);assert.equal(s.realized,0);
    await new Promise(r=>{child.on('exit',r);child.kill('SIGTERM');});
  }
});
