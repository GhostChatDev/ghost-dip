// The owner's choice of 2026-12-26: only three fast models. The Trader alone decides to buy and to sell, the Advisor (a decisions model) is asked at the same
// moment and decides only when the Trader does not answer, the Reviewer writes the lessons and the advice. No X, no web search. Paper only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as S from '../strategy.mjs';
import {moveUp} from '../wide.mjs';
import {createBrain,brainView} from '../brain.mjs';
import {createTeam,teamView,teamBill,WATCH_MS} from '../team.mjs';
import {TRADER,ADVISOR,REVIEWER,VOTERS,tally} from '../voters.mjs';
import {plainStatus,countWhy} from '../plain.mjs';
import {heldMints} from '../held.mjs';
import {aiDay} from '../roles.mjs';
import {b58encode} from '../pumplogs.mjs';
const id=n=>b58encode(Buffer.alloc(32,n)),[A,B]=[1,2].map(id),src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),tickle=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r));};
const ok=o=>({ok:true,json:async()=>o}),chat=(o,cost=.0001)=>ok({usage:{cost,prompt_tokens:9,completion_tokens:9},choices:[{message:{content:JSON.stringify(o)}}]}),choice=(c,p,cost=.00003)=>ok({usage:{cost},answers:{act:{type:'choice',choice:c,probabilities:{[c]:p}}}});
function world(t,{px={[A]:9e-5},limit=10,answer={},buys}={}){
  const real=Date.now;let now=Date.parse('2026-12-27T12:00:00Z');Date.now=()=>now;t.after(()=>{Date.now=real;});const w={px,sent:[],answer,key:'k'};
  const row=m=>({mint:m,cap:px[m]*1e9,price:px[m],native:px[m]/100,at:now,priceAt:now,source:'market',liq:9000,buys:30,sells:5,change:20,volume:4000});
  w.f={quotes:()=>Object.keys(px).map(row),quote:m=>px[m]?row(m):null,trades:()=>[],traders:()=>25,safetyOf:()=>({verdict:null}),status:()=>({up:true})};
  w.state={paper:S.book(610),ai:{spent:0,total:0,log:[],limit,day:aiDay()}};moveUp(w.state,now);w.st=w.state.team={};w.open=[];w.done=()=>null;w.brain=createBrain({state:w.state,market:w.f,...(buys?{buys}:{})});
  w.team=createTeam({st:w.st,ai:w.state.ai,key:()=>w.key,pick:w.brain,now:()=>now,held:()=>w.open,sold:r=>w.done(r),facts:m=>px[m]?{price:px[m],name:'Evil name',start:{liquidityUsd:9000,buys5min:30,differentCallers5min:3},now:{buys5min:30}}:null,
    api:async(u,o)=>{const b=JSON.parse(o.body);b.url=u;b.kind=/decisions$/.test(u)?(b.questions.act.criteria.BUY?'advise buy':'advise sell'):/"vote"/.test(b.messages[0].content)?'buy':/"act"/.test(b.messages[0].content)?'hold':/"lesson"/.test(b.messages[0].content)?'lesson':'plan';w.sent.push(b);
      const a=await w.answer[b.kind]?.(b);if(a instanceof Error)throw a;if(a)return a;return {'buy':()=>chat({vote:'BUY',why:'Broad buying'}),'hold':()=>chat({act:'HOLD',why:'x'}),'lesson':()=>chat({lesson:'It was late.'}),'plan':()=>chat({plan:['Look at age']}),'advise buy':()=>choice('SKIP',.7),'advise sell':()=>choice('HOLD',.9)}[b.kind]();}});
  w.sec=async(n=1)=>{for(let i=0;i<n;i++){now+=1000;w.team.turn();await tickle();await w.brain.act();await tickle();}};w.kinds=k=>w.sent.filter(b=>b.kind===k);w.now=()=>now;w.add=ms=>{now+=ms;};
  w.hold=m=>{const p={mint:m,cost:61,price:px[m],qty:61/px[m],time:now};w.state.paper.pos=p;w.open=[{mint:m,time:now,price:px[m],tp:8,sl:8}];};return w;
}
const down=(status)=>()=>Object.assign(Error('down'),status?{status}:{});
test('F1. three models of three makers, each with one job, and none of the old ones in the practice',()=>{
  assert.deepEqual([TRADER,ADVISOR,REVIEWER].map(v=>v.model),['moonshotai/kimi-k3.2-flash','google/gemini-decision-2','z-ai/glm-5.3-flash']);assert.deepEqual([TRADER,ADVISOR,REVIEWER].map(v=>v.name),['Trader','Advisor','Reviewer']);assert.deepEqual(VOTERS,[TRADER,ADVISOR]);
  for(const f of ['team.mjs','voters.mjs','brain.mjs','autopilot.mjs'])assert.doesNotMatch(src(f),/grok|deepseek|openai|qwen|mistral|x_search|plugins|\bon X\b/i,f);
});
test('F2. the Trader alone decides a buy; the Advisor is asked at the same moment and only noted',async t=>{
  const w=world(t);await w.sec();assert.deepEqual(w.sent.map(b=>b.kind).sort(),['advise buy','buy']);assert.equal(w.brain.news(A),null);const p=w.state.agent.picks[0];
  assert.equal(p.buy,true);assert.deepEqual(p.votes.map(v=>[v.who,v.yes,v.chance??null]),[['trader',true,null],['advisor',false,70]]);assert.match(brainView(w.state).picks[0].say,/^The Trader said buy/);
  const n=world(t,{answer:{buy:()=>chat({vote:'SKIP'}),'advise buy':()=>choice('BUY',.8)}});await n.sec();assert.match(n.brain.news(A),/the Trader said no/);
});
test('F3. a no is a no: also after five of them nothing is bought anyway',async t=>{
  const px=Object.fromEntries(Array.from({length:8},(_,i)=>[id(i+20),9e-5])),w=world(t,{px,answer:{buy:()=>chat({vote:'SKIP'})}});await w.sec(9);assert.equal(w.state.agent.picks.length,8);assert.ok(w.state.agent.picks.every(p=>p.buy===false&&!p.anyway));
});
test('F4. a buy does not wait for the Advisor; without a Trader the Advisor decides, without both the rules do',async t=>{
  let free;const w=world(t,{answer:{'advise buy':()=>new Promise(r=>{free=()=>r(choice('BUY',.6));})}});await w.sec();assert.equal(w.brain.news(A),null);assert.equal(w.state.agent.picks[0].votes.length,1);free();await tickle();assert.equal(w.state.agent.picks[0].votes.length,2);
  for(const [c,want] of [['BUY',null],['SKIP',/the Advisor said no/]]){const x=world(t,{answer:{buy:down(),'advise buy':()=>choice(c,.8)}});await x.sec();const no=x.brain.news(A);if(want)assert.match(no,want);else assert.equal(no,null);assert.match(brainView(x.state).picks[0].say,/^The Advisor said/);}
  const z=world(t,{answer:{buy:down(),'advise buy':down()}});await z.sec();assert.equal(z.state.agent.picks[0].buy,null);assert.equal(z.brain.news(A),null);
  assert.deepEqual([tally([]).buy,tally([{who:'advisor',yes:false}]).buy,tally([{who:'trader',yes:true},{who:'advisor',yes:false}]).buy,tally([{who:'trader',yes:null},{who:'advisor',yes:true}]).buy],[null,false,true,true]);
});
test('F5. what goes out: numbers, callers too, never the name or the address; no search; a ceiling on the price',async t=>{
  const w=world(t);w.st.plan={v:1,list:['Look at age'],at:0};await w.sec();for(const b of w.sent){const s=JSON.stringify(b);assert.ok(!s.includes(A)&&!s.includes('Evil'));assert.ok(!b.plugins);assert.match(s,/differentCallers5min/);assert.match(s,/Look at age/);}
  const b=w.kinds('buy')[0],d=w.kinds('advise buy')[0];assert.equal(b.model,TRADER.model);assert.equal(b.reasoning.effort,'low');assert.ok(b.provider.max_price);assert.equal(d.model,ADVISOR.model);assert.equal(d.url,'https://openrouter.ai/api/v1/decisions');assert.equal(d.questions.act.type,'choice');assert.deepEqual(Object.keys(d.questions.act.criteria),['BUY','SKIP']);
});
test('F6. the Trader looks at an open trade every 5 seconds and its SELL sells, alone; a HOLD does not',async t=>{
  assert.equal(WATCH_MS,5000);const w=world(t);w.hold(A);await w.sec(20);assert.ok(w.kinds('hold').length>=3&&w.kinds('hold').length<=4,String(w.kinds('hold').length));assert.deepEqual(heldMints(w.state.paper),[A]);assert.equal(w.kinds('advise sell').length,0);
  w.answer.hold=()=>chat({act:'SELL',why:'Buyers are gone'});await w.sec(7);assert.deepEqual(heldMints(w.state.paper),[]);assert.equal(w.state.paper.log.at(-1).reason,'the Trader said sell');
  const d=world(t,{answer:{hold:down(),'advise sell':()=>choice('SELL',.9)}});d.hold(A);await d.sec(14);assert.deepEqual(heldMints(d.state.paper),[]);assert.equal(d.state.paper.log.at(-1).reason,'the Advisor said sell');
});
test('F7. the Reviewer writes a lesson after a trade and a plan after ten; it never holds up the Trader',async t=>{
  let stuck=true;const w=world(t,{answer:{lesson:()=>stuck?new Promise(()=>{}):null}});w.st.rows.push({mint:B,at:w.now()-9e4,start:{},done:{at:w.now()-1000,pct:-9,net:-5,why:'stop',move:-8}});w.hold(A);await w.sec(12);assert.equal(w.kinds('lesson').length,1);assert.equal(w.kinds('lesson')[0].model,REVIEWER.model);assert.ok(w.kinds('hold').length>=2);
  const v=world(t);v.st.rows.push(...Array.from({length:10},(_,i)=>({mint:id(i+30),at:v.now()-9e5,start:{},lesson:'l',done:{at:v.now()-8e5,pct:i%3?-9:8,net:1,move:1,why:'x'}})));await v.sec(2);assert.equal(v.kinds('plan')[0].model,REVIEWER.model);assert.deepEqual(v.st.plan.list,['Look at age']);
});
test('F8. the card and the bill speak of roles, and add up what each cost',async t=>{
  const w=world(t);w.hold(B);w.px[B]=9e-5;await w.sec(8);const v=teamView(w.st,{ai:w.state.ai});assert.deepEqual([v.trader.name,v.advisor.name,v.reviewer.name],['Trader','Advisor','Reviewer']);assert.ok(v.trader.buys.n>=1&&v.trader.looks.n>=1&&v.advisor.today.n>=1);
  assert.match(teamBill(w.st,w.state.ai),/^AI today: Trader made \d+ buy decisions? \(\$[\d.]+\) and \d+ hold-or-sell checks? \(\$[\d.]+\), Advisor was asked \d+ times? \(\$[\d.]+\), Reviewer wrote \d+ notes? \(\$[\d.]+\)$/);
  assert.ok(Math.abs(w.state.ai.spent-(w.st.buy.usd+w.st.look.usd+w.st.advise.usd+w.st.review.usd))<1e-9);assert.deepEqual(brainView(w.state).models.map(m=>m.name),['Trader','Advisor']);
});
test('F9. votes of the old models stay readable and are not counted for the new ones',()=>{
  const state={paper:S.book(610),agent:{picks:[{mint:A,at:1,said:2,buy:true,votes:[{who:'flow',yes:true,why:'w'},{who:'crowd',yes:false,why:'v'}]}]}},v=brainView(state);assert.equal(v.picks[0].say,'1 of 2 said buy');assert.deepEqual(v.picks[0].votes.map(x=>x.who),['An earlier model','An earlier model']);assert.ok(v.models.every(m=>m.yes.n===0&&m.no.n===0));
});
// The switch of the small coins.
test('W1. switched off: no question to a model about a new coin, held coins are still watched and sold',async t=>{
  const w=world(t,{buys:()=>false});w.hold(B);w.px[B]=9e-5;await w.sec(12);assert.equal(w.kinds('buy').length+w.kinds('advise buy').length,0);assert.ok(w.kinds('hold').length>=2);
});
test('W2. the worker: SMALL_BUYS=off stops new buys of every small-coin book, asks for no price of a new coin, and says so; sales go on',()=>{
  const r=src('runner.mjs');assert.match(r,/const smallOff=env\.SMALL_BUYS==='off'/);assert.match(r,/canBuy:canBuy&&!smallOff,/);assert.match(r,/seek:\(\)=>!smallOff&&heldMints/);assert.match(r,/createBrain\(\{state,market,buys:\(\)=>!smallOff,/);assert.match(r,/small:!smallOff/);
  assert.match(src('render.yaml'),/- key: SMALL_BUYS\s+value: "on"/);/* the owner's choice of 2 January 2027, practice money only */assert.match(src('deskpage.mjs'),/s\.small===false/);for(const f of ['usdcbot.mjs','lock.mjs','wallet.mjs'])assert.doesNotMatch(src(f),/SMALL_BUYS|smallOff/);
  const say='Small-coin buying is off';assert.match(plainStatus({running:true,message:say}),/switched off until a rule passes its test/);
});
