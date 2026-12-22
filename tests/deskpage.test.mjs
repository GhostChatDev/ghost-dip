import test from 'node:test';
import assert from 'node:assert/strict';
import {desk,report} from '../desk.mjs';
import {book} from '../strategy.mjs';

const mint='A'.repeat(44), other='B'.repeat(44);
const html=async t=>{const {server,url}=await desk(0,()=>({}),()=>{});t.after(()=>server.close());return (await fetch(new URL('/',url).href)).text();};

test('scanned coins are hidden by default and open with one button',async t=>{
  const page=await html(t);
  assert.match(page,/<div id="scans" hidden>/,'the scan list is not shown until asked for');
  assert.match(page,/id="toggle" type="button" aria-expanded="false" aria-controls="scans">Show scanned coins</,'one button opens it');
  assert.match(page,/box\.hidden=!show/,'the button shows and hides the list');
  assert.ok(page.includes("$('scan').replaceChildren"),'the list is filled only inside the hidden box');
});

test('the desk shows the traded coin only; the scan list lives behind the button',async t=>{
  const page=await html(t);
  assert.ok(page.includes("$('tabs').replaceChildren(...(s.traded?["),'the coin tab is the traded coin, nothing else');
  assert.match(page,/No coin traded yet\./,'with no trade there is no coin tab');
  const i=page.indexOf('id="scans" hidden'),j=page.indexOf('id="scan"');
  assert.ok(i>0&&j>i,'the scanner list sits inside the hidden box');
});

test('the desk says what the two AI roles do, without naming models',async t=>{
  const page=await html(t);
  assert.match(page,/AI analyst researches and decides · AI risk check before every order/);
  assert.match(page,/'AI analyst last decided '/,'the analyst\'s own decision is shown');
  assert.doesNotMatch(page,/Jev/,'the model the owner did not choose is gone');
});

test('report says which coin is traded: the open position, else the last trade',()=>{
  const b=book(55);
  assert.equal(report(b,[]).traded,null);
  b.log.push({time:Date.now(),mode:'paper',side:'sell',mint:other,qty:1,price:1,fee:0,reason:'stop'});
  assert.equal(report(b,[]).traded,other);
  b.pos={mint,cost:5,price:1,qty:5,time:Date.now()};
  b.log.push({time:Date.now(),mode:'paper',side:'buy',mint,qty:5,price:1,fee:0,reason:'entry'});
  const r=report(b,[{mint,cap:10000,price:1.1,at:Date.now(),buys:20,sells:5,change:5,volume:900}]);
  assert.equal(r.traded,mint,'the open position wins over the last journal row');
  assert.deepEqual(Object.keys(r).filter(k=>/jev/i.test(k)),[],'the desk no longer reports a Jev threshold');
});
