// The status box in plain words: is it running, what is it doing, and why is there no buy.
import test from 'node:test';
import assert from 'node:assert/strict';
import {plainStatus,countWhy,whyLine} from '../plain.mjs';
const p=(message,x={})=>plainStatus({running:true,message,...x});
test('T1. running: what it does now, in words anybody can read',()=>{
  assert.equal(p('Watching 14 pairs · smart-wallet rule is off: add traders.json to turn it on'),'Running. Checking 14 coins. None fit the buy rules yet.');
  assert.equal(p('Watching 1 pairs'),'Running. Checking 1 coin. None fit the buy rules yet.');
  assert.match(p('Holding',{rules:{takeProfitPct:20,stopLossPct:8,timeMs:600000}}),/^Running\. Holding a coin\. It sells by itself at \+20%, at −8% or after 10 minutes\.$/);
  assert.match(p('Buy: rising momentum'),/bought a coin/i);assert.match(p('Sell: stop loss'),/sold.*stop loss/i);
  assert.match(p('Paper safety: creator unknown — no buy'),/passed the buy rules.*creator unknown/i);
  assert.match(p('Feed down: no new buys. Exits keep running.'),/live trades.*not coming/i);
  for(const m of ['Quote changed','No buy and sell quote: no buy','Quote does not match the price seen: no buy','Price too old or age unknown: no buy','Limit reached','Review blocked entry','STUCK POSITION: no price for '+'A'.repeat(44)+'. Check it by hand.','Data unavailable. No new order. Check open positions; retry next cycle.','Scanning','Scanning (auto start)']){
    const t=p(m);assert.doesNotMatch(t,/traders\.json|terminal|pairs|entry\b|liquidation|[A-Z]{12}/,m);assert.ok(t.length<200,m);assert.match(t,/^Running\. [A-Z]/,m);}
});
test('T2. the AI cannot be asked: that is the reason shown, not "no coin fits"',()=>{
  const t=p('Watching 9 pairs',{aiWhy:'Daily AI limit reached: no entry today'});assert.match(t,/Checking 9 coins\./);assert.match(t,/No buys now: Daily AI limit reached/);assert.doesNotMatch(t,/None fit/);
  assert.match(p('Holding',{aiWhy:'AI is off: no key on the server'}),/no key/);
});
test('T2b. while the AI is being asked the box says so, and an AI that cannot be asked is not counted as a "no"',()=>{
  assert.equal(p('Watching 9 pairs',{asking:true}),'Running. Asking the AI about a coin.');
  const w={};countWhy(w,'Review blocked entry','d','Daily AI limit reached');assert.equal(whyLine(w,'d'),'Why no buy today: the AI could not be asked 1×');
});
test('T3. stopped, and an answer to a button, are shown as they are',()=>{
  assert.equal(plainStatus({running:false,message:'Paused. No liquidation.'}),'Stopped. Press the round button to start.');
  assert.equal(plainStatus({running:false,message:'Ready — paper only'}),'Stopped. Press the round button to start.');
  assert.match(plainStatus({running:false,message:'Bot stays off: the gate is locked.'}),/^Stopped\. Bot stays off: the gate is locked\.$/);
  assert.match(p('Kill switch off. The bot may buy again within its limits.'),/Kill switch off/);
  assert.equal(plainStatus({running:true,message:'Still finishing the last scan. Nothing was changed: press again in a few seconds.'}),'Running. Still finishing the last scan. Nothing was changed: press again in a few seconds.');
});
test('T4. what stopped the buys is counted per day, most first',()=>{
  const w={};for(const m of ['Paper safety: creator unknown — no buy','Paper safety: creator unknown — no buy','Quote changed','Watching 3 pairs','Holding','Buy: rising momentum'])countWhy(w,m,'2026-12-24');
  assert.equal(whyLine(w,'2026-12-24'),'Why no buy today: creator unknown 2× · price moved before the buy 1×');countWhy(w,'Quote changed','2026-12-25');
  assert.equal(whyLine(w,'2026-12-25'),'Why no buy today: price moved before the buy 1×');assert.equal(whyLine(w,'2026-12-26'),'Why no buy today: no coin got that far yet');assert.equal(whyLine(undefined,'x'),'Why no buy today: no coin got that far yet');
});
