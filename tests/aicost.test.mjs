// What the AI costs (paper): the quick checks first, one small web search at a fixed price last, and never two for the same coin. The daily limit is not touched.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ask,pipeline,aiBill,ROLES,ORDER,PAPER_ORDER,WEB_MS} from '../roles.mjs';
import {radarLine} from '../radar.mjs';
import * as S from '../strategy.mjs';

const mint='C'.repeat(44),q={mint,name:'Some coin (SOME)',cap:11000,buys:40,sells:9,change:12,volume:3000},WORD=Object.fromEntries(ROLES.map(r=>[r.id,r.word]));
const which=body=>ROLES.find(r=>[r.job,r.paperJob].some(j=>j&&body.messages[0].content.startsWith(j))).id;
// A made-up OpenRouter: says yes to everything unless told otherwise, with prices as on its price list.
const server=(no={},sent=[])=>({sent,api:async(u,o)=>{const body=JSON.parse(o.body),id=which(body);sent.push({id,body});if(no.status&&id==='research'&&body.plugins[0].engine)return {ok:false,status:no.status,json:async()=>({})};
  return {ok:true,status:200,json:async()=>({usage:{cost:id==='research'?.02:id==='decision'?.003:.00005,prompt_tokens:1,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:no[id]??WORD[id]}}]})};}});
const fresh=()=>({spent:0,limit:.5,log:[],pending:null}),run=(ai,s,paper={},coin=q)=>pipeline(ai,coin,'key',()=>{},s.api,paper?{paper}:{});

test('C1. paper: the web search is the last question, so a coin that fails before it costs no search',async()=>{
  assert.deepEqual([...PAPER_ORDER].sort(),[...ORDER].sort(),'the same five questions, none left out');assert.equal(PAPER_ORDER.at(-1),'research');
  let ai=fresh(),s=server();assert.equal((await run(ai,s)).pass,true);assert.deepEqual(s.sent.map(x=>x.id),PAPER_ORDER);
  for(const id of PAPER_ORDER.slice(0,-1)){ai=fresh();s=server({[id]:'NO WAY'});const p=await run(ai,s);assert.equal(p.pass,false);assert.equal(p.steps.at(-1).role,id);assert.ok(!s.sent.some(x=>x.id==='research'),id);assert.ok(ai.spent<.004,id+' '+ai.spent);}
  ai=fresh();s=server({research:'RISK'});assert.equal((await run(ai,s)).pass,false,'a scam warning still stops the buy');
});
test('C2. a coin that the web search cleared is not searched again for a while; every other check is asked anew',async t=>{
  const real=Date.now;let shift=0;Date.now=()=>real()+shift;t.after(()=>{Date.now=real;});const ai=fresh(),s=server();await run(ai,s);s.sent.length=0;shift=4*60000;
  let p=await run(ai,s);assert.equal(p.pass,true);assert.deepEqual(s.sent.map(x=>x.id),PAPER_ORDER.slice(0,-1));assert.deepEqual(p.steps.map(x=>[x.role,x.pass]),PAPER_ORDER.map(r=>[r,true]));
  s.sent.length=0;p=await run(ai,s,{},{...q,mint:'D'.repeat(44)});assert.ok(s.sent.some(x=>x.id==='research'),'another coin gets its own search');
  s.sent.length=0;shift=WEB_MS+4*60000+1000;await run(ai,s);assert.ok(s.sent.some(x=>x.id==='research'),'too long ago');
});
test('C3. only a clear answer is kept: a warning, a cut-off answer or a failed call never counts as cleared',async()=>{
  for(const said of ['RISK','','CLEAR RISK']){const ai=fresh();await run(ai,server({research:said}));const s=server();await run(ai,s);assert.ok(s.sent.some(x=>x.id==='research'),JSON.stringify(said));}
  const ai=fresh();ai.log.push({mint,role:'research',pass:true,at:Date.now()+9e6,cost:.02});const s=server();await run(ai,s);assert.ok(s.sent.some(x=>x.id==='research'),'a time that lies ahead (the clock was set back) is no proof');
});
test('C4. paper: one small search at a fixed price; if OpenRouter turns that kind down, the old search is asked and nothing is locked',async()=>{
  let ai=fresh(),s=server();await run(ai,s);const web=s.sent.find(x=>x.id==='research').body.plugins;assert.equal(web.length,1);assert.equal(web[0].id,'web');assert.equal(web[0].engine,'parallel');assert.equal(web[0].mode,'turbo');assert.ok(web[0].max_results<=3);
  for(const status of [400,404,422]){ai=fresh();s=server({status});const p=await run(ai,s);assert.equal(p.pass,true,String(status));assert.equal(ai.pending,null);assert.ok(!ai.off);assert.deepEqual(s.sent.filter(x=>x.id==='research').map(x=>!!x.body.plugins[0].engine),[true,false]);}
  for(const status of [401,402,429,500]){ai=fresh();s=server({status});await assert.rejects(run(ai,s));assert.equal(s.sent.filter(x=>x.id==='research').length,1,status+': as before, not asked twice');}
});
test('C5. real money asks as before: the same order, the same search, and no answer is taken from before',async()=>{
  const ai=fresh(),s=server();for(let i=0;i<2;i++){s.sent.length=0;assert.equal((await run(ai,s,null)).pass,true);assert.deepEqual(s.sent.map(x=>x.id),ORDER);assert.deepEqual(s.sent[0].body.plugins,[{id:'web',max_results:2}]);}
});
test('C6. after Stop nothing more is paid, and the day limit still ends it',async()=>{
  let on=true;const ai=fresh(),s=server(),api=async(u,o)=>{on=false;return s.api(u,o);};assert.equal((await pipeline(ai,q,'key',()=>{},api,{on:()=>on,paper:{}})).pass,false);assert.equal(s.sent.length,1);
  const full={...fresh(),spent:.495};assert.equal((await run(full,s)).pass,false);const near={...fresh(),spent:.486};assert.equal((await run(near,server())).pass,false,'an answer that went over the limit buys nothing, as before');assert.ok(near.spent>.5&&near.spent<.5+.021,'at most one question above it');const n=server();await run(near,n);assert.equal(n.sent.length,0,'and then nothing is asked');
});
test('C7. ten coins of which one passes: the bill is a small part of what the old order cost',async()=>{
  const bill=async paper=>{const ai=fresh();for(let i=0;i<10;i++)await run(ai,server(i?{decision:'WAIT'}:{}),paper,{...q,mint:String.fromCharCode(65+i).repeat(44)});return ai.spent;};
  const old=await bill(null),now=await bill({});assert.ok(now<old/3,now+' of '+old);
});
test('C8. the coin rests after the AI said no, whichever question it was; a warning rests longest',async()=>{
  for(const [id,ms] of [['decision',S.restMs('decision')],['risk',S.restMs('risk')],['research',S.restMs('research')]]){const ai=fresh(),s=server({[id]:'NEIN'}),resting=new Map(),g=S.restGate(async x=>(await run(ai,s,{},x)).pass,ai,resting,new Map());
    assert.equal(await g.approve(q),false);assert.ok(Math.abs(resting.get(mint)-Date.now()-ms)<2000,id);}
  const ai=fresh(),yes=new Map(),g=S.restGate(async x=>(await run(ai,server(),{},x)).pass,ai,new Map(),yes);await run(ai,server());assert.equal(await g.approve(q),true);assert.ok(yes.get(mint)>Date.now(),'a yes with the kept search holds like any other');
});
test('C9. the desk counts coins, not questions, and says where the AI money went',()=>{
  const now=Date.now(),day=new Date(now).toISOString().slice(0,10),row=(role,cost,m=mint,at=now)=>({role,cost,mint:m,at});
  const log=[row('research',.09,mint,now-3*864e5),row('risk',.0001),row('exit',.0001),row('decision',.003),row('decision',.003,'D'.repeat(44)),row('research',.02)];
  assert.match(radarLine({day,seen:9,near:5,ok:4},log,day),/the AI was asked about 2$/);
  assert.equal(aiBill(log,day),'AI cost today: $0.026, of that 1 web search $0.020 and 4 quick checks $0.006');assert.equal(aiBill([],day),'');assert.equal(aiBill([row('research',.02),row('research',.02)],day),'AI cost today: $0.040, of that 2 web searches $0.040 and 0 quick checks $0.000');
  assert.equal(aiBill([{role:'risk',cost:NaN,at:now},{cost:.1,at:now},null],day),'');
});
