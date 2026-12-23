// The day changes at midnight UTC. A paper sale counts for the day it is made on, also when a trade triggers it before the next scan
// has looked at the calendar. Nothing here calls the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {book,step,rollover} from '../strategy.mjs';
import {exitFromTrade,installClock,scanBoth,shadowBook} from '../engine.mjs';
import {testBooks,exitTests} from '../testbooks.mjs';

const A='A'.repeat(40),B='B'.repeat(40),MIDNIGHT=Date.UTC(2026,11,21),OLD='2026-12-20',NEW='2026-12-21';
const at=async(time,f)=>{const clock=installClock(time);try{await f(clock);}finally{clock.restore();}};
const row=(price,mint=A)=>({mint,cap:10000,price,native:price/100,at:Date.now(),priceAt:Date.now(),buys:30,sells:5,change:20,volume:5000});
const hold=b=>{b.pos={mint:A,time:Date.now()-60000,qty:1000,price:0.005,cost:5};b.cash-=5;return b;};
const feed=price=>({quote:m=>row(price,m),quotes:()=>[row(price)],coins:()=>[],safetyOf:()=>null,status:()=>({up:true})});
const near=(a,b,why)=>assert.ok(Math.abs(a-b)<1e-9,why+': '+a+' is not '+b);
const result=b=>{const s=b.log.at(-1);return s.qty*s.price-s.fee-5;}; // what the last sale made or lost

test('M1. a loss on a trade just after midnight counts for the new day, and the -$2 limit then stops new buys that day',()=>at(MIDNIGHT-10000,async clock=>{
  const b=hold(book(55));assert.equal(b.day,OLD);
  clock.set(MIDNIGHT+2000);
  assert.equal(await exitFromTrade(b,feed(0.0025),A),'stop');
  assert.equal(b.day,NEW);near(b.daily,result(b),'today');assert.ok(b.daily<-2);
  clock.set(MIDNIGHT+7000);
  assert.equal(await step(b,[row(0.004,B)],async()=>true,async()=>row(0.004,B),()=>true),'Limit reached','the next scan does not wipe it');
  near(b.daily,result(b),'still today');
}));
test('M2. yesterday\'s result is not carried into the new day by such a sale',()=>at(MIDNIGHT-10000,async clock=>{
  for(const before of [-1.9,3]){
    clock.set(MIDNIGHT-10000);const b=hold(book(55));b.daily=before;
    clock.set(MIDNIGHT+2000);await exitFromTrade(b,feed(0.0045),A);
    near(b.daily,result(b),'only this sale');
  }
}));
test('M3. a sale in the last second before midnight still counts for the old day, and the new day starts at zero',()=>at(MIDNIGHT-1000,async clock=>{
  const b=hold(book(55));b.daily=-0.5;
  await exitFromTrade(b,feed(0.0045),A);
  assert.equal(b.day,OLD);near(b.daily,result(b)-0.5,'added to the old day');
  clock.set(MIDNIGHT);rollover(b);assert.equal(b.daily,0);assert.equal(b.day,NEW);
}));
test('M4. every paper book: main, rules only and the test books',()=>at(MIDNIGHT-10000,async clock=>{
  const state={paper:book(55)};state.rules=shadowBook(state.paper);const tests=testBooks(state,0);
  const all=[state.paper,state.rules,...tests.map(t=>t.book)];all.forEach(hold);
  clock.set(MIDNIGHT+2000);const f=feed(0.0025);
  await exitFromTrade(state.paper,f,A);await exitFromTrade(state.rules,f,A);await exitTests(tests,f,A,()=>true);
  clock.set(MIDNIGHT+7000);await scanBoth({b:state.paper,feed:f,feedUp:true,tests,shadow:state.rules});
  assert.equal(all.length,5);for(const b of all){assert.equal(b.pos,null);assert.equal(b.day,NEW);near(b.daily,result(b),'today');}
}));
test('M5. over many days, "today" always equals the sales the log shows for today',()=>at(MIDNIGHT-10000,async clock=>{
  const b=book(9000);let now=MIDNIGHT-10000,seed=7;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
  for(let i=0;i<2000;i++){
    now+=i%3?rnd()*4000:rnd()*3e7;clock.set(now);
    if(rnd()<0.5)rollover(b); // a scan
    if(b.pos)await exitFromTrade(b,feed(0.005*(0.7+rnd()*0.6)),A);else if(rnd()<0.5)hold(b);
    const today=new Date(now).toISOString().slice(0,10);
    const want=b.log.filter(f=>new Date(f.time).toISOString().slice(0,10)===today).reduce((n,f)=>n+f.qty*f.price-f.fee-5,0);
    if(b.log.at(-1)?.time===now){assert.equal(b.day,today);near(b.daily,want,'step '+i);}
  }
  assert.ok(b.log.length>300);
}));
test('M6. a book stopped by its daily loss buys again the next day, from the first scan on',()=>at(MIDNIGHT-10000,async clock=>{
  const b=book(55);b.daily=-2.5;const scan=()=>step(b,[row(0.004,B)],async()=>true,async()=>row(0.004,B),()=>true);
  assert.equal(await scan(),'Limit reached');
  clock.set(MIDNIGHT+2000);
  assert.notEqual(await scan(),'Limit reached');assert.equal(b.daily,0);assert.equal(b.day,NEW);
}));
