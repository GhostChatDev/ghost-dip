// Found on 26 December in the live trades: a coin was bought at the newest offer and "stopped" within a second, on a price from before the buy.
// A practice account judges a held coin only by prices that are newer than its buy. Time still counts, and real money is as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import {book,PAPER,RULES,exitReason,paperReason,exitOnTrade,step} from '../strategy.mjs';
import {WIDE} from '../bigrules.mjs';
import {exitFromTrade} from '../engine.mjs';
const A='A'.repeat(44),T=1.8e12;
const row=(price,priceAt,o={})=>({mint:A,cap:price*1e9,price,native:price/100,at:T,priceAt,liq:9000,buys:30,sells:3,change:9,volume:900,...o});
const bought=(price,at=T,o={})=>{const b=book(610);b.pos={mint:A,price,qty:61/price,cost:61,time:at,cap:9000,...o};return b;};
const clock=(t,ms)=>{const real=Date.now;Date.now=()=>T+ms;t.after(()=>{Date.now=real;});};
test('Z1. a price from before the buy sells nothing: bought at 1.10e-5, last seen at 1e-5',async t=>{
  clock(t,800);const b=bought(1.1e-5),q=row(1e-5,T-4000,{sell:.97e-5});
  assert.equal(paperReason(b,q,WIDE),null);assert.equal(await exitOnTrade(b,q,()=>true,WIDE),null);assert.ok(b.pos);
  assert.equal(await exitFromTrade(b,{quote:()=>q},A,()=>true,WIDE),null);assert.match(await step(b,[q],null,null,()=>true,null,true,{rules:WIDE}),/Holding/);assert.equal(b.log.length,0);
});
test('Z2. the same price seen after the buy is a stop; a target seen before it is no sale either',async t=>{
  clock(t,3000);assert.equal(paperReason(bought(1.1e-5),row(1e-5,T+2000),WIDE),'stop');
  assert.equal(paperReason(bought(1e-5),row(1.2e-5,T-10),WIDE),null);assert.equal(paperReason(bought(1e-5),row(1.2e-5,T+10),WIDE),'profit');
  assert.equal(paperReason(bought(7e-5,T,{cap:7e4}),row(7.7e-5,T-10),WIDE),null,'no TP1');assert.equal(paperReason(bought(7e-5,T,{cap:7e4}),row(7.7e-5,T+10),WIDE),'TP1');
});
test('Z3. after 5 minutes it is sold whatever the age of the price; a price without a known age is judged as before',t=>{
  clock(t,300001);assert.equal(paperReason(bought(1.1e-5),row(1e-5,T-4000),WIDE),'time');
  Date.now=()=>T+1000;assert.equal(paperReason(bought(1.1e-5),row(1e-5,undefined),WIDE),'stop');assert.equal(paperReason(bought(1.1e-5),row(1e-5,T-4000),PAPER),null,'every practice account');
});
test('Z4. real money keeps its own rule',t=>{clock(t,800);assert.equal(exitReason(bought(1.1e-5),row(1e-5,T-4000),true,RULES),'stop');});
