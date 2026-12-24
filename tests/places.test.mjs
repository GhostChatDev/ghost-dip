// Two faults that kept every new coin from the AI after some minutes of running. 1. With 200 traded coins in memory a new launch was the first one to be
// forgotten, so its creator was unknown. 2. A watch that was answered after its coin lost the place stayed open on the server for good.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeed,FEED,WATCH} from '../feed.mjs';
import {startFeed} from '../net.mjs';
import {safety} from '../safety.mjs';

const id=(n,c='A')=>c.repeat(38)+String(n).padStart(6,'9').replace(/0/g,'z');
let now=null;const real=Date.now;test.afterEach(()=>{Date.now=real;});
const coin=n=>({mint:id(n),creator:id(n,'D'),curve:id(n,'C'),reserve:1e9,sig:'born'+n}),left=new Map();
const buy=(f,n,i)=>{const r=(left.get(n)??1e9)-1e6;left.set(n,r);return f.ingest({sig:n+'s'+i+':0',mint:id(n),wallet:id(i,'W'),side:'buy',sol:.5,tokens:1e6,price:5e-7,time:Date.now(),reserve:r});};
test('N1. a full memory does not forget the coin that just launched: with no trade missed its creator stays known',()=>{
  now=1.8e12;Date.now=()=>now;left.clear();
  for(const n of [100,FEED.maxMints,FEED.maxMints+50]){const f=createFeed();f.capSubs(()=>WATCH);left.clear();
    for(let i=1000;i<1000+n;i++){f.addToken(coin(i));buy(f,i,0);now+=750;}
    for(let i=1;i<=30;i++){f.addToken(coin(i));now+=750;}assert.equal(f.curveOf(id(1)),id(1,'C'),n+' traded coins: 30 launches later the first is still known');
    f.addToken(coin(500));assert.ok(f.subs().includes(id(500)),'the newest has a place');now+=750;f.addToken(coin(501));for(let i=0;i<12;i++){now+=300;buy(f,500,i);}
    assert.deepEqual(safety(f.safetyOf(id(500))),{ok:true,why:null},n+' traded coins');}
});
test('N2. the memory still ends: at most 200 coins, and a coin that never traded goes after two minutes',()=>{
  now=1.8e12;Date.now=()=>now;left.clear();const f=createFeed();for(let i=1;i<=2000;i++){f.addToken(coin(i));now+=100;}assert.equal(f.stats().mints,FEED.maxMints);
  const g=createFeed();g.addToken(coin(1));for(let i=1000;i<1000+FEED.maxMints-1;i++){g.addToken(coin(i));buy(g,i,0);}now+=121000;g.addToken(coin(2));assert.equal(g.curveOf(id(1)),null);assert.equal(g.stats().mints,FEED.maxMints);
});
// A made-up Solana server that answers late and counts the watches it holds.
class Late{static all=[];constructor(url){this.url=url;this.readyState=0;this.open=new Set();this.n=1;Late.all.push(this);setTimeout(()=>{this.readyState=1;this.onopen?.();},1);}close(){}
  send(s){const m=JSON.parse(s);if(m.method==='logsSubscribe')setTimeout(()=>{const i=this.n++;this.open.add(i);this.onmessage({data:JSON.stringify({id:m.id,result:i})});},30);if(m.method==='logsUnsubscribe')this.open.delete(m.params[0]);}}
const nap=ms=>new Promise(r=>setTimeout(r,ms));
test('N3. coins that come and go faster than the server answers leave no open watch behind',async t=>{
  Late.all=[];left.clear();const f=createFeed();f.capSubs(()=>WATCH);for(let i=1000;i<1030;i++){f.addToken(coin(i));buy(f,i,0);} // coins that trade keep most places
  const link=startFeed(f,{WS:Late});t.after(()=>link.stop());await nap(10);
  const portal=Late.all.find(s=>s.url.includes('pump')),rpc=Late.all.find(s=>!s.url.includes('pump'));
  for(let i=1;i<=150;i++){portal.onmessage({data:JSON.stringify({txType:'create',mint:id(i),traderPublicKey:id(i,'D'),bondingCurveKey:id(i,'C'),signature:'s'+i,vTokensInBondingCurve:1e9})});await nap(3);}
  await nap(80);assert.equal(link.watching().size,WATCH);assert.equal(rpc.open.size,WATCH,'the server holds '+rpc.open.size+' watches');
});
test('N4. a hot new coin whose first buys were missed keeps its place while it trades: without it the coin was dropped two seconds before it came into the buy range',()=>{
  now=1.8e12;Date.now=()=>now;left.clear();const f=createFeed();f.capSubs(()=>WATCH);f.setSolUsd(150);
  for(let i=1000;i<1060;i++){f.addToken(coin(i));buy(f,i,0);} // whole coins that traded once and are quiet now
  now+=60000;f.addToken(coin(1));left.set(1,1e9-2e7);for(let i=0;i<4;i++){now+=400;buy(f,1,i);}for(let i=1;i<=8;i++)f.addToken(coin(1+i));
  assert.equal(f.safetyOf(id(1)).creatorSold,null,'a hole');assert.ok(f.subs().includes(id(1)));for(let i=4;i<40;i++){now+=1500;buy(f,1,i);}assert.ok(f.subs().includes(id(1)));
  f.setKept({mint:id(1),creator:id(1,'D'),tokens:5,at:now});now+=6000;assert.ok(f.safetyOf(id(1)).moved!==true,'no launch buy known, so nothing is proven');now+=130000;for(let i=1000;i<1060;i++)buy(f,i,1);buy(f,1,99);assert.ok(!f.subs().includes(id(1)),'after three minutes the hole counts: the place goes to a coin that can be bought');
});
test('N5. between coins that are equal in all else the one with the most buys in the last 20 seconds is watched first, not the one that traded last',()=>{
  now=1.8e12;Date.now=()=>now;left.clear();const f=createFeed();f.capSubs(()=>WATCH);f.setSolUsd(150);for(let i=1;i<=30;i++)f.addToken(coin(i));
  for(let k=0;k<12;k++)buy(f,1,k);now+=3000;for(let i=2;i<=30;i++){buy(f,i,0);now+=10;}assert.ok(f.subs().includes(id(1)));
});
test('N6. a coin that comes back before the server answered, and whose second request is refused, leaves no watch open',async t=>{
  Late.all=[];left.clear();const f=createFeed();let on=true;f.capSubs(()=>WATCH);const real=f.subs.bind(f);f.subs=(...a)=>on?real(...a):[];f.addToken(coin(1));
  const link=startFeed(f,{WS:Late});t.after(()=>link.stop());await nap(10);const rpc=Late.all.find(s=>!s.url.includes('pump'));const send=rpc.send.bind(rpc);let refuse=false;
  rpc.send=s=>{const m=JSON.parse(s);if(refuse&&m.method==='logsSubscribe'){setTimeout(()=>rpc.onmessage({data:JSON.stringify({id:m.id,error:{message:'no'}})}),45);return;}send(s);};
  await nap(50);f.addToken(coin(2));link.sync();await nap(2);on=false;link.sync();on=true;refuse=true;link.sync();await nap(70);refuse=false;link.sync();await nap(60);link.sync();await nap(40);
  assert.equal(link.watching().size,2);assert.equal(rpc.open.size,2,'the server holds '+rpc.open.size+' watches');
});
test('N7. real money keeps its order: with its 12 watches the coin that traded last goes first, as before',()=>{
  const go=most=>{now=1.8e12;Date.now=()=>now;left.clear();const f=createFeed();f.capSubs(()=>most);f.setSolUsd(150);for(let i=1;i<=30;i++)f.addToken(coin(i));for(let k=0;k<12;k++)buy(f,1,k);now+=3000;for(let i=2;i<=30;i++){buy(f,i,0);now+=10;}return f.subs();};
  assert.ok(go(WATCH).includes(id(1)));const real=go(12);assert.ok(!real.includes(id(1)));assert.equal(real[0],id(30));
});
