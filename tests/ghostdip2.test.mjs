// What the independent review of the one agent found (2026-12-25). Paper only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as S from '../strategy.mjs';
import {moveUp} from '../wide.mjs';
import {createBrain,brainView} from '../brain.mjs';
import {createTeam,teamView,teamBill} from '../team.mjs';
import {VOTERS} from '../voters.mjs';
import {realGate} from '../lock.mjs';
import {heldMints} from '../held.mjs';
import {aiDay} from '../roles.mjs';
import {b58encode} from '../pumplogs.mjs';
const id=n=>b58encode(Buffer.alloc(32,n)),[A,B]=[1,2].map(id),src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),tickle=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r));};
const reply=(o,cost)=>({ok:true,json:async()=>({usage:{cost,prompt_tokens:9,completion_tokens:9},choices:[{finish_reason:'stop',message:{content:JSON.stringify(o)}}]})});
const choice=(c,p=.8,cost=.00003)=>({ok:true,json:async()=>({usage:{cost},answers:{act:{choice:c,probabilities:{[c]:p}}}})});
const trade=(b,cap,net,time)=>b.log.push({mode:'paper',side:'buy',mint:A,time,price:1,qty:5,fee:0,at:{cap}},{mode:'paper',side:'sell',mint:A,time:time+1,price:1+net/5,qty:5,fee:0,reason:'x'});
function world(t,{px={[A]:9e-5},limit=10,on=()=>true,answer={}}={}){
  const real=Date.now;let now=Date.parse('2026-12-25T12:00:00Z');Date.now=()=>now;t.after(()=>{Date.now=real;});const w={px,sent:[],key:'k',answer};
  const row=m=>({mint:m,cap:px[m]*1e9,price:px[m],native:px[m]/100,at:now,priceAt:now,source:'market',liq:9000,buys:30,sells:5,change:20,volume:4000});
  w.f={quotes:()=>Object.keys(px).map(row),quote:m=>px[m]?row(m):null,trades:()=>[],traders:()=>25,safetyOf:()=>({verdict:null}),status:()=>({up:true})};
  w.state={paper:S.book(100),ai:{spent:0,total:0,log:[],limit,day:aiDay()}};moveUp(w.state,now);w.st=w.state.team??={};w.open=[];w.done=()=>null;w.brain=createBrain({state:w.state,market:w.f,on});
  w.team=createTeam({st:w.st,ai:w.state.ai,key:()=>w.key,on,pick:w.brain,now:()=>now,held:()=>w.open,sold:r=>w.done(r),facts:m=>px[m]?{price:px[m],name:'Coin',start:{liquidityUsd:9000},now:{}}:null,
    api:async(u,q)=>{const b=JSON.parse(q.body),s=b.messages?.[0].content;b.kind=b.questions?'advise':/"vote"/.test(s)?'vote':/"act"/.test(s)?'watch':/"lesson"/.test(s)?'lesson':'plan';w.sent.push(b);const a=w.answer[b.kind]?.(b);if(a instanceof Error)throw a;if(a)return a;
      return b.kind==='advise'?choice(b.questions.act.criteria.BUY?'BUY':'HOLD'):reply({vote:{vote:'BUY',why:'x'},watch:{act:'HOLD'},lesson:{lesson:'l'},plan:{plan:['look']}}[b.kind],.0001);}});
  w.sec=async(n=1)=>{for(let i=0;i<n;i++){now+=1000;w.team.turn();await tickle();await w.brain.act();}};w.kinds=k=>w.sent.filter(b=>b.kind===k);w.now=()=>now;w.add=ms=>{now+=ms;};
  w.hold=m=>{const p={mint:m,cost:5,price:px[m]??9e-5,qty:5/9e-5,time:now};if(!w.state.paper.pos)w.state.paper.pos=p;else (w.state.paper.more??=[]).push(p);w.open=[...w.open,{mint:m,time:now,price:9e-5,tp:8,sl:8}];return p;};return w;
}
test('H1. the lock on real money never got looser: small coins that lost after the move still count against it',()=>{
  const s={paper:S.book(100),big:{v:3,since:5000,first:5000}};for(let i=0;i<200;i++)trade(s.paper,9000,.01,i*10);assert.equal(realGate(s,0).ok,true);
  for(let i=0;i<50;i++)trade(s.paper,12000,-.1,6000+i*10);for(let i=0;i<50;i++)trade(s.paper,9e4,.2,7000+i*10);assert.equal(realGate(s,0).ok,false);assert.ok(realGate(s,0).net<0);
});
test('H2. a decision becomes "bought" only by a real buy, and a no stays a no',async t=>{
  const px=Object.fromEntries(Array.from({length:9},(_,i)=>[id(i+20),9e-5])),w=world(t,{px,answer:{vote:()=>reply({vote:'SKIP'},.0001)}});await w.sec(9);const p=w.state.agent.picks;
  assert.deepEqual(p.map(x=>x.buy),Array(9).fill(false));assert.ok(p.every(x=>!x.bought));w.hold(p.at(-1).mint);await w.sec();assert.equal(p.at(-1).bought,true);assert.equal(p.filter(x=>x.bought).length,1);
});
test('H3. a Reviewer that does not answer rests alone: the decisions and the watching go on',async t=>{
  const w=world(t,{answer:{lesson:()=>Error('timeout')}});w.st.rows.push({mint:id(9),at:w.now()-9e4,start:{},done:{at:w.now()-1e3,pct:1,move:1,why:'x'}});w.hold(B);w.px[B]=9e-5;await w.sec(3);assert.equal(w.kinds('lesson').length,1);assert.ok(!w.state.ai.off);assert.equal(w.kinds('vote').length,1);
  await w.sec(15);assert.ok(w.kinds('watch').length>=2);assert.equal(w.kinds('lesson').length,1,'it rests');await w.sec(10);assert.equal(w.kinds('lesson').length,2);await w.sec(60);assert.equal(w.kinds('lesson').length,2,'twice at most');
});
test('H4. the last part of the day\'s money is for the decisions: the Reviewer stops before it',async t=>{
  const w=world(t,{limit:10});w.state.ai.spent=9.5;w.st.rows.push({mint:id(9),at:w.now()-9e4,start:{},done:{at:w.now()-1e3,pct:1,move:1,why:'x'}});w.hold(B);w.px[B]=9e-5;await w.sec(3);assert.equal(w.kinds('lesson').length,0);assert.equal(w.kinds('vote').length,1);
});
test('H5. the plan and the trades of the old rules are put away with the old accounts, so they do not steer the new votes',()=>{
  const row=(at,done)=>({mint:A,at,start:{},...(done?{done:{at:at+1,pct:1}}:{})}),s={paper:S.book(100),ai:{log:[],total:0},team:{plan:{v:4,list:['Avoid coins up more than 10 percent']},rows:[row(1,true),row(2,false)],buy:{n:3,usd:1},day:'d'}};
  moveUp(s,50);assert.equal(s.team.plan,undefined);assert.deepEqual(s.team.rows.map(r=>r.at),[2]);assert.equal(s.team.buy.usd,1,'the bill of today stays');const old=s.past.find(p=>p.key==='team');assert.equal(old.plan.v,4);assert.equal(old.rows.length,1);const n=JSON.stringify(s);moveUp(s,60);assert.equal(JSON.stringify(s),n);
});
test('H6. a new key wakes the models at once',async t=>{
  const px=Object.fromEntries(Array.from({length:4},(_,i)=>[id(i+20),9e-5])),w=world(t,{px});w.answer.vote=()=>w.key==='k'?Object.assign(Error('no'),{status:401}):null;await w.sec(3);assert.equal(w.kinds('vote').length,1);w.key='good';await w.sec(2);assert.ok(w.kinds('vote').length>=2);
});
test('H7. a SELL without a live price waits for one, 15 seconds at most; the page calls a trade sold only when it is',async t=>{
  const w=world(t),p=w.hold(A);delete w.px[A];w.brain.sell(A,'the Trader said sell',p.time);await w.sec(10);assert.deepEqual(heldMints(w.state.paper),[A]);w.px[A]=9e-5;await w.sec();assert.deepEqual(heldMints(w.state.paper),[]);assert.doesNotMatch(src('deskpage.mjs'),/second model agreed: sold/);
});
test('H8. a word on one trade never sells the next one in the same coin',async t=>{
  const w=world(t);const p=w.hold(A);w.brain.sell(A,'the Trader said sell',p.time-60000);await w.sec();assert.deepEqual(heldMints(w.state.paper),[A]);w.brain.sell(A,'the Trader said sell',p.time);await w.sec();assert.deepEqual(heldMints(w.state.paper),[]);
});
test('H9. a coin that comes and goes waits for the models once, not again and again',t=>{
  const w=world(t);w.brain.can=true;assert.match(w.brain.news(A),/waiting/);w.add(16000);assert.equal(w.brain.news(A),null);const keep=w.px[A];delete w.px[A];w.add(20000);assert.equal(w.brain.news(A),null);w.px[A]=keep;assert.equal(w.brain.news(A),null);
});
test('H10. the texts: the real USDC bot does not sell by the rules of the paper desk, and nothing speaks of the old X check',()=>{
  assert.doesNotMatch(src('deskpage.mjs'),/same rules as the paper desk/);assert.doesNotMatch(src('RENDER.md'),/minute at most for the X check/);assert.doesNotMatch(src('render.yaml'),/the two AI models work beside/);assert.equal(VOTERS.length,2);
});
test('H11. the owner sees one name, Ghost Dip, and roles inside it: no name of an AI model is shown or told',async t=>{
  const NAMES=/grok|deepseek|\bgpt|qwen|\bglm\b|openai|x-ai|kimi|gemini|moonshot/i,w=world(t);w.hold(B);w.px[B]=9e-5;await w.sec(20);const view=teamView(w.st,{ai:w.state.ai}),b=brainView(w.state);
  assert.deepEqual([...b.models.map(m=>m.name),view.reviewer.name],['Trader','Advisor','Reviewer']);assert.deepEqual(b.picks[0].votes.map(v=>v.who),['Trader','Advisor']);
  for(const x of [JSON.stringify(view),JSON.stringify(b),teamBill(w.st,w.state.ai),src('RENDER.md'),src('deskpage.mjs'),...[...src('runner.mjs').matchAll(/say\('[^']*'\)/g)].map(m=>m[0])])assert.doesNotMatch(x,NAMES);assert.match(teamBill(w.st,w.state.ai),/Trader made 1 buy decision /);
});
