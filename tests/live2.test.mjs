import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createFeed} from '../feed.mjs';
import {refreshPaid,connect} from '../net.mjs';
import {book} from '../strategy.mjs';
import {report,desk} from '../desk.mjs';

// Fake data only. No network.
const B58='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789';
const coin=i=>(B58[i%57]+B58[Math.floor(i/57)%57]).repeat(22);   // valid base58 44-char fake mints
const curve='D'.repeat(44),up={up:true,portal:{up:true},rpc:{up:true},mints:2,lastTradeAt:Date.now()};
let n=0;
const trade=(f,mint,wallet,side,sol,age)=>f.ingest({sig:String(++n).padStart(88,'S'),mint,wallet,side,sol,
  tokens:sol*1e7,price:1e-7,time:Date.now()-age});
const good=async()=>({ok:true,json:async()=>[{type:'tokenProfile',status:'approved'}]});

test('F1. a coin whose paid check keeps failing cannot starve the others; it is asked again after a minute',async()=>{
  const f=createFeed(),busy=coin(1),other=coin(2);f.setSolUsd(100);
  f.addToken({mint:busy,curve,creator:null});f.addToken({mint:other,curve,creator:null});
  trade(f,busy,coin(20),'buy',1,1000);trade(f,other,coin(21),'buy',1,5000);   // busy is the newest coin
  const calls=[],t=Date.now();
  const fetchFn=async url=>{calls.push(url);return url.endsWith(busy)?{ok:false,json:async()=>[]}:good();};
  for(let i=0;i<4;i++)await refreshPaid(f,[busy,other],{fetchFn,now:()=>t+i*3000});
  assert.equal(f.coins().find(c=>c.mint===other).paid,'yes');
  assert.equal(f.coins().find(c=>c.mint===busy).paid,'unknown');
  assert.equal(calls.filter(u=>u.endsWith(busy)).length,1,'the failing coin was asked once, not four times');
  assert.ok(f.coins().find(c=>c.mint===busy).paidAt>0);
  await refreshPaid(f,[busy,other],{fetchFn,now:()=>t+62000});
  assert.equal(calls.filter(u=>u.endsWith(busy)).length,2,'asked again after a minute');
});

test('F2. the live list shows the top buyers of each coin with their full wallet addresses',()=>{
  const f=createFeed(),m=coin(1);f.setSolUsd(100);f.addToken({mint:m,curve,creator:null});
  const [w1,w2,w3,w4]=[coin(20),coin(21),coin(22),coin(23)];
  trade(f,m,w1,'buy',1,4000);trade(f,m,w2,'buy',5,3000);trade(f,m,w3,'buy',3,2000);trade(f,m,w4,'buy',0.5,1000);
  trade(f,m,w1,'buy',2,500);                                    // w1 bought twice: 3 SOL in total
  const tops=f.coins()[0].topBuyers;
  assert.deepEqual(tops.map(b=>b.wallet),[w2,w1,w3]);
  assert.ok(Math.abs(tops[0].sol-5)<1e-9&&Math.abs(tops[1].sol-3)<1e-9);
  assert.equal(tops.length,3);
});

test('F6. each coin carries its recent price points and its last trades for the detail view',()=>{
  const f=createFeed(),m=coin(1),idle=coin(2);f.setSolUsd(100);
  f.addToken({mint:m,curve,creator:null});f.addToken({mint:idle,curve,creator:null});
  trade(f,m,coin(20),'buy',1,4000);trade(f,m,coin(21),'sell',2,2000);
  const c=f.coins().find(x=>x.mint===m),none=f.coins().find(x=>x.mint===idle);
  assert.equal(c.spark.length,2);assert.ok(c.spark[0].t<c.spark[1].t,'oldest first');
  assert.equal(c.tape.length,2);assert.deepEqual(c.tape.map(x=>x.side),['sell','buy'],'newest trade first');
  assert.deepEqual(none.spark,[]);assert.deepEqual(none.tape,[]);
});

test('F3. the page has Copy on every coin row and a Copy all addresses button; its script is valid',async t=>{
  const {server,url}=await desk(0,()=>({cash:55}),()=>{});t.after(()=>server.close());
  const html=await (await fetch(new URL('/',url).href)).text();
  assert.match(html,/id="copyall"/);assert.match(html,/Copy all addresses/);
  assert.match(html,/setAttribute\('aria-label','Copy address of '/,'each row button names the address it copies');
  assert.match(html,/navigator\.clipboard\.writeText/);
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const file='ghost-scratch/page-script.js';fs.mkdirSync('ghost-scratch',{recursive:true});fs.writeFileSync(file,script);
  const r=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});
  assert.equal(r.status,0,'page script parses: '+r.stderr);
});

test('F4. report carries every address for Copy all while the visible rows stay capped at 60',()=>{
  const f=createFeed();f.addToken({mint:coin(1),curve,creator:null});
  for(let i=100;i<179;i++)f.addToken({mint:coin(i),curve,creator:null});
  const r=report(book(55),[],up,null,f.coins());
  assert.equal(r.liveTotal,80);assert.equal(r.live.length,60);assert.equal(r.liveMints.length,80);
  assert.deepEqual(report(book(55),[],up).liveMints,[]);
});

test('F5. a socket that goes silent is closed so it reconnects; a live one is left alone',()=>{
  const socks=[];let ping=null;
  class Fake{constructor(u){this.url=u;this.readyState=1;socks.push(this);}send(){}close(){this.readyState=3;this.onclose?.();}}
  const socket=connect({url:'wss://example.invalid',WS:Fake,wait:()=>null,idleMs:60000,now:()=>clock,every:fn=>{ping=fn;return null;}});
  socket.send({x:1});
  ping();assert.equal(socks[0].readyState,1,'fresh socket: not closed');
  clock+=61000;ping();assert.equal(socks[0].readyState,3,'silent for 61 s: closed');
  const second=connect({url:'wss://example.invalid',WS:Fake,wait:()=>null,idleMs:60000,now:()=>clock,every:fn=>{ping=fn;return null;}});
  clock+=50000;second.send({x:1});socks[1].onmessage({data:'{}'});   // a message arrives 50 s in
  clock+=30000;ping();assert.equal(socks[1].readyState,1,'a message resets the clock: not closed 30 s after it');
  socket.close();second.close();
});
let clock=1000;
