// What the AI costs (paper): the quick checks first, one small web search at a fixed price last, and never two for the same coin. The daily limit is not touched.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ask,pipeline,aiBill,aiDay,aiStartLimit,aiState,ROLES,ORDER,PAPER_ORDER,WEB_MS} from '../roles.mjs';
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
  const bill=(log,aside=0,d=day)=>aiBill({log,spent:9,day,...(aside?{aside:{day:d,usd:aside}}:{})},day);
  assert.equal(bill(log),'AI cost today: $0.026, of that 1 web search $0.020 and 4 quick checks $0.006');assert.equal(bill([]),'');assert.equal(bill([row('research',.02),row('research',.02)]),'AI cost today: $0.040, of that 2 web searches $0.040 and 0 quick checks $0.000');
  assert.equal(bill([{role:'risk',cost:NaN,at:now},{cost:.1,at:now},null]),'');assert.equal(aiBill({spent:0},day),'');
  // A call without an answer is booked against the limit (aiRetry). The line must add up to the "AI spent today" beside it.
  assert.equal(bill([row('decision',.003)],.1),'AI cost today: $0.103, of that 0 web searches $0.000, 1 quick check $0.003 and $0.100 set aside for calls without an answer');
  assert.equal(bill([],.05),'AI cost today: $0.050, of that 0 web searches $0.000, 0 quick checks $0.000 and $0.050 set aside for calls without an answer');assert.equal(bill([],.4,'2020-01-01'),'','that was another day');
  // The real booking: a call without an answer, then `ai clear`. A call that was answered just after midnight is not one of them.
  const ai={...fresh(),day,pending:{at:now-9e5,role:'research',mint}};S.aiRetry(ai);ai.pending={at:now-9e5,role:'research',mint};S.aiRetry(ai);ai.pending={at:now,role:'risk',mint};S.clearAi(ai);
  assert.match(aiBill(ai,day),/^AI cost today: \$0\.110, .* and \$0\.110 set aside for calls without an answer$/);assert.equal(ai.spent,.11);
  assert.equal(aiBill({log:[row('research',.02,mint,now-864e5)],spent:.02,day},day),'','asked before midnight, answered after it');
});
test('C10. when one kind of question keeps failing the AI rests longer each time, although the others are answered: a short outage does not use up the day',async t=>{
  const real=Date.now;let shift=0;Date.now=()=>real()+shift;t.after(()=>{Date.now=real;});
  const down=(id,status)=>{const s=server();return async(u,o)=>{const b=JSON.parse(o.body);if(which(b)!==id)return s.api(u,o);if(status)return {ok:false,status,json:async()=>({})};throw Error('timeout');};};
  const rests=async(api,n,paper={dayLoss:0})=>{const ai=fresh(),out=[];for(let i=0;i<n;i++){assert.equal(await S.gate(ai,'key',()=>{},()=>true,api,true,{paper})(q),false);out.push(Math.round((ai.wait.until-Date.now())/60000));shift+=ai.wait.until-Date.now()+1;assert.equal(S.aiRetry(ai),true);}return {out,ai};};
  for(const id of ['research','decision'])for(const status of [0,502])assert.deepEqual((await rests(down(id,status),5)).out,[1,2,4,8,10],id+' '+status);
  const {ai}=await rests(down('research',429),4);assert.ok(ai.spent<.02,'busy costs no search');
  assert.equal(await S.gate(ai,'key',()=>{},()=>true,server().api,true,{paper:{dayLoss:0}})(q),true);assert.equal(ai.fails,0,'an answer to the very question that failed ends the count');
  assert.deepEqual((await rests(down('research'),3,null)).out,[1,2,4],'real mode as before');
  const old=fresh();old.fails=3;await run(old,server());assert.equal(old.fails,0,'a count from a saved state of before ends too');
  const later=(await rests(down('research'),4)).ai;shift+=20*60000;await run(later,server({decision:'WAIT'}));assert.equal(later.fails,4,'the search may still be down');
  shift+=11*60000;await run(later,server({decision:'WAIT'}));assert.equal(later.fails,0,'half an hour later it is no longer "in a row"');
  const boot=fresh();await S.gate(boot,'key',()=>{},()=>true,down('research'),true,{paper:{dayLoss:0}})(q);S.aiRetry(boot,{boot:true});assert.equal(boot.fails,0);await run(boot,server());assert.equal(boot.fails,0);
});
test('C11. the owner set $10 a day (2026-12-25); a dollar sign, quotes or spaces around the number do no harm, and anything unreadable stays at the small default',()=>{
  const yaml=readFileSync(join(import.meta.dirname,'../render.yaml'),'utf8'),set=/- key: AI_DAILY_USD\s+value: "([^"]*)"/.exec(yaml)[1];assert.equal(aiStartLimit({},{AI_DAILY_USD:set}),10);assert.match(yaml,/- key: TRADING_MODE\s+value: "paper"/);
  for(const v of ['5','5.00','$5','5$',' 5 ','"5"','\u201c$5\u201d','$ 5','5 $'])assert.equal(aiStartLimit({},{AI_DAILY_USD:v}),5,v);
  for(const v of ['','$','five','5 a day','-5','$-5','5,00','1,000','NaN','Infinity',undefined])assert.equal(aiStartLimit({},{AI_DAILY_USD:v}),.5,String(v));
  assert.equal(aiStartLimit({},{AI_DAILY_USD:'$0'}),0,'zero is a choice: no paid calls');
  const ai={...fresh(),spent:.58,day:aiDay()};assert.equal(aiState(ai,'key').ok,false);aiStartLimit(ai,{AI_DAILY_USD:set});assert.equal(aiState(ai,'key').ok,true,'after the restart the AI goes on the same day');assert.equal(ai.spent,.58,'what was spent today still counts');
});
