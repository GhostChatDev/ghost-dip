// The Goal card: what the owner works towards, step by step, from the saved paper trades. It never promises a profit and changes nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {goalsView,GOAL} from '../goals.mjs';
import {liveGate} from '../strategy.mjs';

const DAY=864e5,now=1.8e12,times=(n,perDay=10)=>Array.from({length:n},(_,i)=>now-(n-1-i)*DAY/perDay);
const view=(o={})=>goalsView({running:true,aiFrom:'server',aiUsed:true,asked:0,closes:0,net:0,times:[],open:false,lowered:null,armed:false,now,...o});
const step=(g,id)=>g.steps.find(s=>s.id===id),states=g=>g.steps.map(s=>s.now).join(' ');
test('G1. a new bot: one next step at a time, and it says what to do',()=>{
  let g=view({running:false});assert.equal(states(g),'next later later later later later later');assert.match(step(g,'ready').say,/round button/);assert.match(step(view({aiFrom:null}),'ready').say,/AI key/);
  g=view();assert.equal(states(g),'done next later later later later later');assert.match(step(g,'ai').say,/few.*hour|patience|wait/i);assert.equal(g.have,0);assert.equal(g.need,200);assert.match(g.say,/0 of 200/);
  assert.ok(!step(view({aiUsed:false}),'ai'),'a bot without the AI has no such step');
});
test('G2. trades close one step after the other, each with the day it was reached',()=>{
  let g=view({asked:3,closes:1,net:-.4,times:times(1)});assert.equal(states(g),'done done done next later later later');assert.equal(step(g,'first').at,now);assert.equal(step(g,'lessons').at,undefined);assert.match(step(g,'lessons').say,/1 of 50/);
  g=view({asked:90,closes:60,net:2.5,times:times(60)});assert.equal(states(g),'done done done done next later later');assert.match(step(g,'trades').say,/60 of 200/);assert.match(step(g,'profit').say,/\+\$2\.50/);assert.equal(step(g,'profit').now,'later','60 good trades are no proof');assert.equal(step(g,'lessons').at,times(60)[49]);assert.equal(step(g,'first').at,times(60)[0]);
});
test('G3. 200 trades: only a profit after fees and AI cost reaches the goal; a loss says so plainly and keeps the lock',()=>{
  let g=view({asked:300,closes:200,net:-3.2,times:times(200)});assert.equal(states(g),'done done done done done next later');assert.match(step(g,'profit').say,/-\$3\.20/);assert.match(step(g,'profit').say,/must get better/);assert.match(step(g,'real').say,/stays locked/);assert.doesNotMatch(g.say,/reached/i);assert.match(g.say,/goes on with practice money/);
  g=view({asked:300,closes:200,net:0,times:times(200)});assert.equal(step(g,'profit').now,'next');
  g=view({asked:300,closes:214,net:4.1,times:times(214),open:true,armed:true});assert.equal(states(g),'done done done done done done done');assert.match(g.say,/reached/i);assert.match(step(g,'real').say,/Only you.*lose all/);
  for(const closes of [199,200])for(const net of [-1,0,1])assert.equal(view({closes,net,times:times(closes)}).steps.at(-1).now==='done',closes===200&&net>0,closes+' '+net);
  assert.equal(GOAL,200);assert.match(liveGate({log:[]},0).reason,/Need 200 /,'the same number as the lock');
});
test('G4. the pace: only with enough trades, never a promise',()=>{
  assert.match(view({asked:9,closes:40,times:times(40,10)}).say,/about 16 days/);assert.doesNotMatch(view({asked:9,closes:3,times:times(3)}).say,/days/,'three trades say nothing');
  assert.doesNotMatch(view({asked:9,closes:40,times:times(40,10).map(t=>t-30*DAY)}).say,/about/,'no trade in the last week');assert.match(view({asked:9,closes:195,times:times(195,50)}).say,/about 1 day /);
  for(const g of [view(),view({closes:120,net:9,asked:9,times:times(120)}),view({closes:210,net:9,asked:9,times:times(210)})])assert.doesNotMatch(JSON.stringify(g),/guarantee|will earn|will make|safe/i);
});
test('G5. the owner lowered the number: the lock may be open, the goal stays 200',()=>{
  const g=view({asked:9,closes:25,net:1,times:times(25),open:true,lowered:20});assert.equal(step(g,'real').now,'later');assert.match(step(g,'real').say,/you set.*20.*goal stays 200/i);
  const early=step(view({asked:9,closes:5,net:-1.5,times:times(5),lowered:20}),'real').say;assert.match(early,/own limit.*after 20 trades.*without a profit.*goal stays 200/i,'said before it opens, not after');assert.doesNotMatch(early,/Locked until then/);
});
test('G9. with real money on, or the lock open, no line of the card says that it is locked or that practice goes on',()=>{
  for(const real of ['usdc','sol'])for(const [closes,net] of [[25,1],[210,-4.2],[210,-.03],[214,4]]){const g=view({asked:9,closes,net,times:times(closes),open:real==='usdc'||net>0,lowered:real==='usdc'?20:null,armed:true,real}),t=JSON.stringify(g);
    assert.doesNotMatch(t,/locked|goes on with practice|days? to go|lock is open already/i,t);assert.match(step(g,'real').say,/Real money is ON now/);assert.match(step(g,'real').say,/lose all/);if(!(closes>=200&&net>0)){assert.match(step(g,'real').say,/not reached/);assert.match(g.say,/no new paper trades/);}}
  for(const lowered of [0,20,199]){const t=JSON.stringify(view({asked:9,closes:210,net:-4,times:times(210),open:true,lowered}));assert.doesNotMatch(t,/stays locked|Locked until/i);assert.match(t,/lock is open already/);}
});
test('G10. ready means that it can buy: a refused key or no credit is the next step; a used-up day is told, and mends itself',()=>{
  for(const aiStatus of [401,402,403]){const g=view({asked:3,closes:60,times:times(60),aiWhy:'OpenRouter refused the AI key: check the key',aiStatus});assert.equal(step(g,'ready').now,'next');assert.match(step(g,'ready').say,/refused the AI key.*Set-up card/);assert.doesNotMatch(g.say,/to go/);}
  let s=step(view({aiWhy:'Daily AI limit reached: no entry today'}),'ready');assert.equal(s.now,'done');assert.match(s.say,/Daily AI limit reached/);assert.doesNotMatch(s.say,/has what it needs/);
  s=step(view({aiFrom:null,aiWhy:'AI is off: no key on the server'}),'ready');assert.equal(s.now,'next');assert.match(s.say,/needs an AI key/);
  assert.equal(step(view({real:'usdc',aiWhy:'OpenRouter refused the AI key',aiStatus:401}),'ready').now,'done','the real USDC bot asks no AI');
});
test('G11. no number of days while nothing is added, and the AI step counts only real questions',()=>{
  const o={asked:9,closes:60,net:1,times:times(60)};assert.match(view(o).say,/about 14 days to go/);const g=view({...o,running:false});assert.doesNotMatch(g.say,/to go/);assert.match(g.say,/bot is stopped/);assert.doesNotMatch(view({...o,aiFrom:null}).say,/to go/);
  assert.match(view({...o,closes:210,net:-1,running:false}).say,/stopped/);assert.equal(step(view({...o,asked:0}),'ai').now,'next');
});
test('G12. the test is passed but the server is not set up for real money: it says to look at the Set-up card first',()=>{
  const s=step(view({asked:9,closes:210,net:10,times:times(210),open:true}),'real').say;assert.match(s,/Set-up card/);assert.match(s,/lose all/);assert.doesNotMatch(s,/Only you can do it, in the Bot card/);
});
test('G6. odd numbers never break the card',()=>{
  for(const o of [{closes:NaN,net:NaN,times:null},{closes:undefined,net:undefined,times:undefined},{closes:5,times:[]},{closes:300,net:1,times:times(3)}]){const g=view(o),t=JSON.stringify(g);assert.doesNotMatch(t,/NaN|undefined|Invalid/);assert.equal(g.steps.length,7);}
});
test('G7. the worker fills it from the paper book only; the private link learns nothing about real money from it',()=>{
  const r=readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');assert.match(r,/goals:goalsView\(\{/);const src=readFileSync(new URL('../goals.mjs',import.meta.url),'utf8');assert.doesNotMatch(src,/fetch\(|process\.env|SECRET/);
  assert.doesNotMatch(r.match(/goals:goalsView\(\{[^\n]*/)[0],/state\.bot|state\.live|botKey/);assert.match(r.match(/goals:goalsView\(\{[^\n]*/)[0],/aiWhy:whyNoAi\(\),aiStatus:state\.ai\.wait\?\.status,.*real:botOn\?'usdc':live\?'sol':null,armed:botArmed/);
});
