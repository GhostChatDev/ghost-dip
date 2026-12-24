// Bugs found by the full scan of the trade loop, the live data and the saved numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {connect,startFeed} from '../net.mjs';
import {createFeed,parseNewToken} from '../feed.mjs';
import {decide} from '../engine.mjs';
import {book} from '../strategy.mjs';
import {ask,aiDay} from '../roles.mjs';
import {createRecorder} from '../record.mjs';
import {record,portfolioView} from '../portfolio.mjs';
const M='4Nd1mYwJ1Qw7h3Cz9pXfVtK2sBgRkLmN8uEyTaHcDvZx',N='7Xb2nZxK2Rw8j4Dz1qYgWuL3tChSmMnP9vFzUbJdEwAy';
const at=async(ms,fn)=>{const real=Date.now;Date.now=()=>ms;try{return await fn();}finally{Date.now=real;}};
// Like Node's own WebSocket on a dead link: close() waits for an answer that never comes, so onclose never fires.
class Dead{static all=[];constructor(url){this.url=url;this.readyState=0;Dead.all.push(this);}send(){}close(){this.readyState=2;}}
test('F1. a dead link that never says goodbye is replaced after 60 s, also when it never opened, and old news from it is ignored',()=>{
  for(const opened of [true,false]){
    Dead.all=[];let t=0,tick;const waits=[],states=[],got=[];
    const c=connect({url:'wss://x',WS:Dead,idleMs:60000,now:()=>t,every:f=>{tick=f;return 0;},wait:(f,d)=>waits.push([f,d]),rand:()=>.5,onMessage:m=>got.push(m),onState:up=>states.push(up)});
    const first=Dead.all[0];if(opened){first.readyState=1;first.onopen();}
    t=50000;tick();assert.equal(waits.length,0);t=61000;tick();assert.equal(waits.length,1,'a new try is planned');assert.equal(states.at(-1),false);tick();assert.equal(waits.length,1,'once');
    waits[0][0]();assert.equal(Dead.all.length,2);first.onmessage?.({data:'old'});first.onclose?.();assert.deepEqual(got,[]);assert.equal(waits.length,1);c.close();
  }
});
test('F2. the Solana trade link has the same 60 s check as the new-coin link',()=>{
  Dead.all=[];const ticks=[],real=[globalThis.setInterval,Date.now];let t=1e12;globalThis.setInterval=f=>{ticks.push(f);return 0;};Date.now=()=>t;
  const waits=[];let link;
  try{link=startFeed(createFeed(),{WS:Dead,wait:f=>waits.push(f),held:()=>null,also:()=>[]});for(const s of Dead.all){s.readyState=1;s.onopen?.();}t+=61000;ticks.forEach(f=>f());}
  finally{[globalThis.setInterval,Date.now]=real;}
  assert.equal(Dead.all.length,2);assert.equal(waits.length,2,'both links are opened again');link.stop();
});
test('F3. the AI research gets the coin name; it is cut short and cleaned',async()=>{
  const t=parseNewToken({txType:'create',mint:M,traderPublicKey:N,name:'Moon\nCat'+'x'.repeat(90),symbol:'MCAT'});assert.ok(t.name.startsWith('Moon Cat'));assert.ok(t.name.length<=60);assert.match(t.name,/MCAT/);
  assert.equal(parseNewToken({txType:'create',mint:M,name:7}).name,undefined);
  const f=createFeed();f.setSolUsd(100);f.addToken(t);f.ingest({sig:'s1',mint:M,wallet:N,side:'buy',sol:1,tokens:1e6,price:1e-6,time:Date.now()});assert.equal(f.quote(M).name,t.name);
  let sent;await ask({spent:0,limit:.5,day:aiDay(),pending:null,log:[]},'research',f.quote(M),'k',()=>{},async(u,o)=>{sent=o.body;return {ok:true,json:async()=>({usage:{cost:0},choices:[]})};});assert.match(sent,/Moon Cat/);
});
test('F4. a held coin is watched right after a restart, before anything is known about it',()=>{assert.deepEqual(createFeed().subs(M),[M]);});
test('F5. the list of "paid" answers stays small',()=>{const f=createFeed(),id=i=>'A'.repeat(38)+String(i).padStart(6,'1').replace(/0/g,'z');
  for(let i=0;i<5000;i++)f.setPaid(id(i),'yes');assert.ok(f.paidCount()<=2000);});
const held=(x={})=>({...book(50),pos:{mint:M,time:Date.now()-3600000,qty:4e5,price:1e-5,cost:5},...x});
test('F6. both price sources down: no sale at an old price; with the link up a quiet coin still sells',async()=>{
  const row=()=>[{mint:M,cap:1e4,price:1e-5,native:1e-7,at:Date.now(),fetchedAt:Date.now(),priceAt:Date.now()-120000,source:'feed',buys:1,sells:1,change:0,volume:1}];
  let b=held();await decide({b,feed:null,rows:row(),feedUp:false});assert.ok(b.pos,'kept');b=held();await decide({b,feed:null,rows:row(),feedUp:true});assert.equal(b.pos,null);
});
test('F7. a coin with no price at all for 30 minutes is written off at zero, so the paper book can go on; never while our own link is down',async()=>{
  const now=Date.now();for(const [mins,up,gone] of [[29,true,false],[31,false,false],[31,true,true]]){
    const b=held({stuck:{mint:M,since:now-mins*60000}});const r=await decide({b,feed:null,rows:[],feedUp:up});assert.equal(b.pos===null,gone,mins+' '+up);
    if(gone){assert.match(r,/^Sell: no price/);assert.ok(b.cash<=50);assert.ok(b.daily<-4.9);assert.equal(b.log.at(-1).mode,'paper');assert.match(b.log.at(-1).reason,/no price/);}
  }
  const b=held({stuck:{mint:M,since:now-31*60000}});b.pos.time=now-1000;await decide({b,feed:null,rows:[],feedUp:true});assert.ok(b.pos,'not before its own time limit');
});
test('F8. a scan that began before midnight never replaces a day that is already packed',t=>{
  const dir=mkdtempSync(join(tmpdir(),'gd-rec-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));let n=Date.parse('2026-12-23T23:59:50Z');
  const r=createRecorder({dir,now:()=>n});r.record('sol',1);n+=20000;r.maintain();assert.ok(existsSync(join(dir,'2026-12-23.jsonl.gz')));r.record('tick',{},n-15000);r.maintain();
  assert.ok(existsSync(join(dir,'2026-12-23.jsonl.gz')));assert.ok(!existsSync(join(dir,'2026-12-23.jsonl')));assert.match(readFileSync(join(dir,'2026-12-24.jsonl'),'utf8'),/"tick"/);
});
test('F9. the value line keeps its first point, and its points are spread by time',()=>{
  const now=1.8e12,H=36e5,s={paper:book(55),ai:{log:[]},history:Array.from({length:5200},(_,i)=>({t:now-(5200-i)*H,cash:55,pos:0,total:55+i}))};
  record(s,{now,running:true});assert.ok(s.history.length<=5000);assert.equal(s.history[0].total,55,'the start stays');
  const h=[];for(let i=0;i<700;i++)h.push({t:now-30*24*H+i*H,total:1});for(let i=0;i<1400;i++)h.push({t:now-1400*6e4+i*6e4,total:2});
  const pts=portfolioView({paper:book(55),ai:{log:[]},history:h},'all',{now}).points,late=pts.filter(p=>p.total===2).length/pts.length;assert.ok(pts.length<=302);assert.ok(late<.12,'the last day is 3% of the time, not '+late);assert.equal(pts[0].t,h[0].t);assert.equal(pts.at(-1).t,h.at(-1).t);
});
