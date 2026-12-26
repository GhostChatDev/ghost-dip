// The mind of Ghost Dip (brain.mjs) and its questions (team.mjs). Until 2026-12-25 these tests were about a separate AI account; the owner made it one
// agent. What became of each: B1 G1, B2 G3, B3 G4, B4 G8, B5 and B20 G9, B6 B6 below, B7 G11, B9 G12, B14 G15, B16 G6 and G7, B17 G16, B18 and B10 B10 below, B22 G17
// (G = tests/ghostdip.test.mjs). The other numbers stand below, now for the one account. Of anysize.test.mjs: N8 and N10 G9 and G10, N9 G6, P2 G9, G12 and G13, P3 G18, R1 G6 and G16, R4 B10, R9 and R10 B23.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../strategy.mjs';
import {readFileSync} from 'node:fs';
import {WIDE,moveUp} from '../wide.mjs';
import {createBrain} from '../brain.mjs';
import {createTeam,teamView} from '../team.mjs';
import {VOTERS} from '../voters.mjs';
import {factsOf} from '../autopilot.mjs';
import {watchView} from '../watch.mjs';
import {aiDay} from '../roles.mjs';
import {report} from '../desk.mjs';
import {radarLine} from '../radar.mjs';
import {heldMints} from '../held.mjs';
import {b58encode} from '../pumplogs.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),id=n=>b58encode(Buffer.alloc(32,n)),[A,B,C]=[1,2,3].map(id),tickle=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r));};
const reply=(o,cost=.0001)=>({ok:true,json:async()=>({usage:{cost,prompt_tokens:9,completion_tokens:9},choices:[{finish_reason:'stop',message:{content:JSON.stringify(o)}}]})});
const choice=(c,p=.8,cost=.00003)=>({ok:true,json:async()=>({usage:{cost},answers:{act:{choice:c,probabilities:{[c]:p}}}})});
function world(t,{px={[A]:9e-5},limit=10,at='2026-12-25T12:00:00Z',on=()=>true,answer=null}={}){
  const real=Date.now;let now=Date.parse(at);Date.now=()=>now;t.after(()=>{Date.now=real;});const w={px,sent:[],old:0};
  const row=m=>({mint:m,cap:px[m]*1e9,price:px[m],native:px[m]/100,at:now,priceAt:now-w.old,source:'market',liq:9000,buys:30,sells:5,change:20,volume:4000});
  w.f={quotes:()=>Object.keys(px).map(row),quote:m=>px[m]?row(m):null,trades:()=>[],traders:()=>25,safetyOf:()=>({verdict:null}),status:()=>({up:true})};
  w.state={paper:S.book(100),ai:{spent:0,total:0,log:[],limit,day:aiDay()}};moveUp(w.state,now);w.st=w.state.team={};w.open=[];w.done=()=>null;
  w.brain=createBrain({state:w.state,market:w.f,on});
  w.team=createTeam({st:w.st,ai:w.state.ai,key:()=>'k',on,pick:w.brain,now:()=>now,held:()=>w.open,sold:r=>w.done(r),facts:m=>px[m]?{price:px[m],name:'Coin',start:{liquidityUsd:9000},now:{}}:null,
    api:async(u,q)=>{const b=JSON.parse(q.body),s=b.messages?.[0].content;b.kind=b.questions?'advise':/"vote"/.test(s)?'vote':/"act"/.test(s)?'watch':/"lesson"/.test(s)?'lesson':'plan';w.sent.push(b);const a=answer?.(b);if(a)return a;
      return b.kind==='advise'?choice(b.questions.act.criteria.BUY?'SKIP':'HOLD'):reply({vote:{vote:'SKIP',why:'x'},watch:{act:'HOLD'},lesson:{lesson:'l'},plan:{plan:['look']}}[b.kind]);}});
  w.sec=async(n=1)=>{for(let i=0;i<n;i++){now+=1000;w.team.turn();await tickle();await w.brain.act();}};w.kinds=k=>w.sent.filter(b=>b.kind===k);w.now=()=>now;w.add=ms=>{now+=ms;};
  w.hold=m=>{const p={mint:m,cost:5,price:px[m],qty:5/px[m],time:now};if(!w.state.paper.pos)w.state.paper.pos=p;else (w.state.paper.more??=[]).push(p);w.open.push({mint:m,time:now,price:px[m],tp:8,sl:8});};return w;
}
test('B6. the decisions stop at the limit of the day, and they cost so little that hundreds fit under a few cents',async t=>{
  const px=Object.fromEntries(Array.from({length:60},(_,i)=>[id(i+20),9e-5]));const w=world(t,{px,limit:.03});await w.sec(400);assert.ok(w.state.ai.spent<=.03,'spent '+w.state.ai.spent);assert.ok(w.kinds('vote').length>=70,String(w.kinds('vote').length));assert.equal(w.brain.can,false);w.add(301000);assert.equal(w.brain.news(id(20)),null,'the rules go on alone');
});
test('B8. a sale without a price waits for one, at most 15 seconds, and is not done while the bot is stopped',async t=>{
  let run=true;const w=world(t,{on:()=>run});w.hold(A);const keep=w.px[A];delete w.px[A];w.brain.sell(A,'x');await w.sec(3);assert.deepEqual(heldMints(w.state.paper),[A]);w.px[A]=keep;await w.sec();assert.deepEqual(heldMints(w.state.paper),[]);
  const v=world(t,{on:()=>run});v.hold(A);run=false;v.brain.sell(A,'x');await v.sec(2);assert.deepEqual(heldMints(v.state.paper),[A]);run=true;v.add(15000);await v.sec();assert.deepEqual(heldMints(v.state.paper),[A],'too old by now');
});
test('B10. a second trade in the same coin is a trade of its own: its own looks, its own lesson',async t=>{
  const w=world(t);w.hold(A);await w.sec(5);const first=w.kinds('watch').length;assert.ok(first>=1);w.done=()=>({at:w.now(),pct:1,net:.1,why:'time'});w.open=[];await w.sec(3);assert.equal(w.kinds('lesson').length,1);w.done=()=>null;w.add(600000);w.open=[{mint:A,time:w.now(),price:9e-5,tp:8,sl:8}];await w.sec(5);
  assert.ok(w.kinds('watch').length>first);assert.equal(w.st.rows.length,2);assert.equal(w.st.rows[1].lesson,undefined);
});
test('B11. lessons and the plan come from all trades; those of older accounts are not in the verdict on a model',()=>{
  const r=(who,pct)=>({mint:A,at:1,start:{},...(who?{who}:{}),sell:{move:3},lesson:'l',done:{at:2,pct,move:1,why:'x'}});const st={rows:[r(null,5),r('wide',-5),r('ai',9)]};
  assert.equal(factsOf(st.rows).finished,3);const v=teamView(st,{ai:{day:'x',limit:1}});assert.equal(v.trader.sell.n,1);assert.deepEqual(v.rows.map(x=>x.who??null),['ai','wide',null]);
});
test('B12. the Reviewer writes a missing lesson before a plan, and a decision waits for neither',async t=>{
  const w=world(t,{px:{[A]:9e-5,[C]:9e-5}});w.st.rows.push(...Array.from({length:10},(_,i)=>({mint:id(i+30),at:w.now()-9e5,start:{},...(i?{lesson:'l'}:{}),done:{at:w.now()-8e5,pct:1,net:.1,move:1,why:'x'}})));w.hold(C);await w.sec();
  assert.deepEqual([w.kinds('lesson').length,w.kinds('plan').length,w.kinds('vote').length],[1,0,1]);await w.sec();assert.equal(w.kinds('plan').length,1);
});
test('B13. strangers see nothing of it',()=>{assert.doesNotMatch(JSON.stringify(watchView({brain:{picks:[{say:'SECRET'}],models:[{say:'SECRET'}]},team:{why:'SECRET'}})??{}),/SECRET/);});
test('B15. a fault while asking never stops the trading',async t=>{
  const w=world(t);w.brain.next=()=>{throw Error('x');};assert.throws(()=>w.team.turn());assert.match(src('runner.mjs'),/try\{team\?\.turn\(\);\}catch\{/);w.add(20000);assert.equal(createBrain({state:{paper:S.book(100),ai:{log:[]}},market:null}).news(A),null);
});
test('B19. the Trader looks at every open trade in turn, also when it is slow',async()=>{
  let now=1e12,free=[];const rows=[A,B,C].map(mint=>({mint,time:now,price:1,tp:1,sl:1})),n={};
  const ai={spent:0,total:0,log:[],limit:5,off:false,day:aiDay()},team=createTeam({st:{},ai,key:()=>'k',held:()=>rows,sold:()=>null,facts:m=>({price:1,now:{m}}),now:()=>now,api:async(u,q)=>{const b=JSON.parse(q.body);const m=JSON.parse(b.messages[1].content).m;n[m]=(n[m]??0)+1;await new Promise(r=>free.push(r));return reply({act:'HOLD'},.00002);}});
  for(let s=0;s<300;s++){now+=1000;team.turn();await tickle();if(s%6===5)free.splice(0).forEach(f=>f());await tickle();}
  assert.ok([A,B,C].every(m=>n[m]>=12),JSON.stringify(n));
});
test('B21. a question of the old AI account is not counted in the numbers of this one',()=>{
  const t=Date.now()-3e5,b=S.book(100);b.log.push({side:'buy',mint:A,time:t,price:1,qty:5,fee:.05},{side:'sell',mint:A,time:t+6e4,price:.8,qty:5,fee:.05,reason:'stop'});
  const go=(...log)=>report({...b,mode:'paper'},[],null,null,[],[],null,log,null,true).books.ai.closed,no={role:'analyst',mint:A,at:t-3e4,cost:.01,pass:false};
  assert.deepEqual([go(),go({...no,pick:true}),go(no)],[1,1,0]);assert.match(radarLine({},[{role:'analyst',mint:A,at:Date.now(),pick:true}],aiDay()),/asked about 0$/);
});
test('B23. many coins at once never stop the buying: each waits 15 seconds at most, and the one with a yes gets the next price questions',async t=>{
  const px=Object.fromEntries(Array.from({length:30},(_,i)=>[id(i+20),9e-5])),w=world(t,{px,answer:b=>b.kind==='vote'?new Promise(()=>{}):null});await w.sec();const l=Object.keys(px);assert.ok(l.every(m=>/waiting/.test(w.brain.news(m))));w.add(15500);assert.ok(l.every(m=>w.brain.news(m)===null));
  const y=world(t,{answer:b=>b.kind==='vote'?reply({vote:'BUY'}):null});assert.equal(y.brain.waits(A),0);y.brain.asked(A,9e-5);assert.equal(y.brain.waits(A),1);y.brain.voted(A,[{who:VOTERS[0].id,yes:true}]);assert.equal(y.brain.waits(A),2);y.add(61000);assert.equal(y.brain.waits(A),0);
});
