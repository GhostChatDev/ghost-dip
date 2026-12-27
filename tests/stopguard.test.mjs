// An idea taken from open-source bots (freqtrade's StoplossGuard, written anew here): after 3 stops within an hour the practice account
// buys nothing for an hour. It does not make a losing rule win; it loses less while the market is bad (research/github-ideas). Paper only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {book,step,stopPause,RULES,PAPER} from '../strategy.mjs';
import {WIDE} from '../bigrules.mjs';
import {createBrain} from '../brain.mjs';
import {plainStatus,countWhy,whyLine} from '../plain.mjs';
import {moveUp,wideView} from '../wide.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),T=1.8e12,M=60000,coin=n=>String.fromCharCode(65+n).repeat(44);
const sales=(b,...list)=>list.forEach(([min,reason],i)=>b.log.push({mode:'paper',side:'buy',mint:coin(i),time:T+min*M-5000,price:1,qty:61,fee:1},{mode:'paper',side:'sell',mint:coin(i),time:T+min*M,price:.9,qty:61,fee:1,reason}));
const clock=(t,min)=>{const real=Date.now;Date.now=()=>T+min*M;t.after(()=>{Date.now=real;});};
const row=()=>({mint:coin(20),cap:9100,price:1e-5,native:1e-7,at:Date.now(),priceAt:Date.now(),buys:31,sells:6,change:18,volume:4200});
const ready=b=>{const q=row();b.seen={[q.mint]:{price:9e-6,at:Date.now()-5000}};return q;};
test('S1. only the practice account of Ghost Dip has it: 3 stops',()=>{assert.equal(WIDE.pauseAfterStops,3);assert.equal(RULES.pauseAfterStops,undefined);assert.equal(PAPER.pauseAfterStops,undefined);});
test('S2. three stops within an hour pause for an hour after the third; two do not, nor three spread over more than an hour, nor other sales',()=>{
  const p=(min,...l)=>{const b=book(610);sales(b,...l);return stopPause(b,WIDE,T+min*M);};
  const three=[[0,'stop'],[20,'stop'],[59,'stop']];assert.equal(p(59,...three),true);assert.equal(p(118,...three),true,'an hour after the third');assert.equal(p(119.5,...three),false);
  assert.equal(p(30,[0,'stop'],[20,'stop']),false);assert.equal(p(70,[0,'stop'],[20,'stop'],[61,'stop']),false);assert.equal(p(30,[0,'time'],[10,'stop'],[20,'profit'],[25,'stop']),false);
  assert.equal(p(59,[0,'stop'],[20,'stop'],[59,'stop'],[59.5,'profit']),true,'a good sale after them does not lift it');assert.equal(p(59,...three,[200,'stop']),true,'nothing later than now counts');
  const b=book(610);sales(b,...three);assert.equal(stopPause(b,PAPER,T+59*M),false);
});
test('S3. while paused nothing is bought, and an hour later it buys again',async t=>{
  clock(t,30);const b=book(610);sales(b,[0,'stop'],[10,'stop'],[20,'stop']);let q=ready(b);
  assert.match(await step(b,[q],async()=>true,async()=>q,()=>true,null,true,{rules:WIDE}),/^Paused: 3 stops within an hour/);assert.ok(!b.pos);
  Date.now=()=>T+81*M;q=ready(b);assert.equal(await step(b,[q],async()=>true,async()=>q,()=>true,null,true,{rules:WIDE}),'Buy: rising momentum');
});
test('S4. a held coin is sold as ever while paused',async t=>{
  clock(t,30);const b=book(610);sales(b,[0,'stop'],[10,'stop'],[20,'stop']);b.pos={mint:coin(20),price:1e-5,qty:61e5,cost:61,time:T,cap:9100};
  assert.equal(await step(b,[{...row(),price:9e-6}],async()=>true,async()=>null,()=>true,null,true,{rules:WIDE}),'Sell: stop');
});
test('S5. no model is asked about a coin while paused, and the page says why nothing is bought',async t=>{
  clock(t,30);const b=book(610);sales(b,[0,'stop'],[10,'stop'],[20,'stop']);
  const market={quotes:()=>[row()],quote:row,status:()=>({up:true}),safetyOf:()=>({verdict:null}),traders:()=>25};assert.equal(createBrain({state:{paper:b},market}).next(),null);
  const said='Paused: 3 stops within an hour';assert.match(plainStatus({running:true,message:said}),/3 stops within an hour, so it waits an hour/);const w={};countWhy(w,said,'d');assert.match(whyLine(w,'d'),/waiting after 3 stops/);
  const state={paper:book(610)};moveUp(state,1);assert.equal(wideView(state).rules.pause,3);assert.match(src('deskpage.mjs'),/wd\.rules\.pause/);
  for(const f of ['lock.mjs','wallet.mjs','usdcbot.mjs'])assert.doesNotMatch(src(f),/pauseAfterStops|stopPause/);
});
