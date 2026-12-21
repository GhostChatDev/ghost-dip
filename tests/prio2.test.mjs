import test from 'node:test';
import assert from 'node:assert/strict';
import {book} from '../strategy.mjs';
import {report} from '../desk.mjs';

// Fake data only. No network.
const B58='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789';
const coin=i=>(B58[i%57]+B58[Math.floor(i/57)%57]).repeat(22);
const row=(m,cap,extra={})=>({mint:m,cap,price:cap/1e9,native:cap/1e11,at:Date.now(),fetchedAt:Date.now(),
  dex:'pumpfun',liq:0,buys:22,sells:5,change:5,volume:800,...extra});
const up={up:true,portal:{up:true},rpc:{up:true},mints:2,lastTradeAt:Date.now()};

test('R1. the explained coin is the one the bot can really weigh: fresh and passing beats stale with more net buys',()=>{
  const now=Date.now();
  const stale=row(coin(1),9000,{priceAt:now-9000,buys:90,sells:1});   // more net buys, but too old
  const good=row(coin(2),10000,{priceAt:now-500});                    // fresh and passes
  const p=report(book(55),[stale,good],up).picks;
  assert.equal(p.mint,good.mint);
  assert.match(p.why,/passes the entry rules/i);
});

test('R2. a stale coin that passes the filter beats one that fails the filter',()=>{
  const now=Date.now();
  const weak=row(coin(1),9000,{priceAt:now-500,buys:14,sells:0});     // fresh, more net buys, but only 14 buys (needs 15)
  const stale=row(coin(2),10000,{priceAt:now-9000,buys:16,sells:3});  // passes the filter, old price
  const p=report(book(55),[weak,stale],up).picks;
  assert.equal(p.mint,stale.mint);
  assert.match(p.why,/older than 5 s/i);
});

test('R3. a passing coin is never explained by a guess: the desk quotes the bot\'s real last decision',()=>{
  const now=Date.now(),r=row(coin(1),9000,{priceAt:now-500});
  const p=report(book(55),[r],up,{text:'Quote changed',at:now-4000}).picks;
  assert.doesNotMatch(p.why,/waiting for its price to rise/i);
  assert.doesNotMatch(p.why,/Quote changed/,'the coin line never claims the last loop answer is about this coin');
  assert.match(p.text,/Last loop \(any coin, 4 s ago\): Quote changed/,'the last loop answer is shown on its own, with its age');
  assert.match(report(book(55),[r],up,null).picks.text,/Last loop: none since start/,'after Stop the old answer is gone');
});

test('R5. yesterday\'s daily loss is not a reason today: the limit counts only the current UTC day',()=>{
  const r=row(coin(1),9000,{priceAt:Date.now()-500});
  const old=book(55);old.daily=-2;old.day='2020-01-01';              // lost $2 on an earlier day
  const p=report(old,[r],up);
  assert.equal(p.today,0);
  assert.doesNotMatch(p.picks.why,/daily limit/i);
  const now=book(55);now.daily=-2;                                    // lost $2 today
  assert.match(report(now,[r],up).picks.why,/daily limit/i);
});

test('R4. known blockers are named: last sold coin, cash below $10, daily loss limit',()=>{
  const now=Date.now(),r=row(coin(1),9000,{priceAt:now-500});
  const sold=book(55);sold.last=r.mint;
  assert.match(report(sold,[r],up).picks.why,/last coin sold/i);
  const poor=book(55);poor.cash=5;
  assert.match(report(poor,[r],up).picks.why,/cash/i);
  const lost=book(55);lost.daily=-2;
  assert.match(report(lost,[r],up).picks.why,/daily limit/i);
});
