// Step 2 and 3: a daily AI limit (set on the server, $0.50 by default, reset each day), and a decision with its reason
// on every entry. All AI calls here go to a FAKE: nothing is paid.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ask,pipeline,ORDER,aiDay,aiToday,aiLimitOf,aiRoom,aiState} from '../roles.mjs';
import {review} from '../strategy.mjs';

const KEY='fake-key', mint='A'.repeat(44);
const q={mint,name:'Test coin',cap:10000,buys:30,sells:10,change:20,volume:9000};
const answer=(cost=0.001,word='CLEAR')=>async()=>({ok:true,json:async()=>({usage:{cost,prompt_tokens:10,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:word}}]})});
const fresh=()=>({spent:0,day:aiDay(),pending:null,log:[]});
const save=()=>{};
const askOne=async(api,ai=fresh())=>{const calls=[];const fake=async(u,o)=>{calls.push(JSON.parse(o.body));return api();};return {calls,r:await ask(ai,'research',q,KEY,save,fake)};};

// The fake AI answers each step with the word that step wants, unless told to say otherwise.
const smart=()=>async(u,o)=>answer(0.001,(JSON.parse(o.body).messages[0].content.match(/one word only: (\w+)/)??[])[1])();
test('the limit comes from the book (AI_DAILY_USD on the server), else the old $0.10 cap',()=>{
  assert.equal(aiLimitOf({limit:0.5}),0.5);
  assert.equal(aiLimitOf({limit:-1}),0.1);
  assert.equal(aiLimitOf({limit:'x'}),0.1);
  assert.equal(aiLimitOf({}),0.1);
});

test('money spent yesterday does not count today',()=>{
  const ai=fresh();ai.day='2000-01-01';ai.spent=5;ai.limit=0.5;
  aiToday(ai);
  assert.equal(ai.spent,0,'the spend resets on a new day');
  assert.equal(aiRoom(ai),0.5,'the full limit is back');
});

test('a call that would pass the limit is not made: no charge, no network',async()=>{
  const ai={...fresh(),limit:0.5,spent:0.495};
  const {calls,r}=await askOne(answer(),ai);
  assert.equal(r,null);assert.equal(calls.length,0);assert.equal(ai.spent,0.495);
  assert.ok(aiRoom(ai)<0.01,'less than one cent of room is left');
});

test('the real cost from the provider is added to today',async()=>{
  const {r}=await askOne(answer(0.003),);
  assert.equal(r,true);
  const ai=fresh();await ask(ai,'research',q,KEY,save,answer(0.003));
  assert.equal(ai.spent,0.003);
});

test('an unknown charge stops everything and is kept until cleared',async()=>{
  const ai=fresh();let set=false;
  await assert.rejects(ask(ai,'research',q,KEY,()=>{},async()=>({ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:'CLEAR'}}]})})),/Unknown charge/);
  assert.ok(ai.pending,'the unknown call is kept');
  const {calls,r}=await askOne(answer(),ai);
  assert.equal(r,null);assert.equal(calls.length,0);
});

test('a wrong word is no pass, and the step is logged with its reason',async()=>{
  const ai=fresh();
  const r=await ask(ai,'research',q,KEY,save,answer(0.001,'RISK'));
  assert.equal(r,false);
  assert.equal(ai.log.at(-1).said,'RISK');
});

// Step 3: with the AI switched on, off or failed means NO buy. The decision and its reason come back with it.
const dec=(o={})=>({...q,...o});
test('a refused entry returns a decision with the step and reason that stopped it',async()=>{
  const ai=fresh();
  // The fake AI says RISK to the research step (its system text starts "Research this") and passes the rest.
  const p=await pipeline(ai,dec(),KEY,save,async(u,o)=>answer(0.001,JSON.parse(o.body).messages[0].content.startsWith('Research')?'RISK':'CLEAR')());
  assert.equal(p.pass,false);
  assert.equal(p.steps[0].role,'research');assert.equal(p.steps[0].pass,false);assert.equal(p.steps[0].said,'RISK');
});

test('a passed entry gets five passes and one decision',async()=>{
  const ai=fresh(),p=await pipeline(ai,dec(),KEY,save,smart());
  assert.equal(p.pass,true);assert.equal(p.steps.length,ORDER.length);assert.equal(ai.log.length,5);
});

test('the gate returns the reason when the AI is off, failed or has no key',()=>{
  for(const ai of [{off:true},{off:false,pending:{at:1},spent:0,day:aiDay()}]){
    const g=aiState(ai,KEY);
    assert.equal(g.ok,false);assert.ok(g.why.length>0);
  }
  assert.equal(aiState({spent:0,day:aiDay()},KEY).ok,true);
});

test('old review() still works with the daily limit',async()=>{
  const ai=fresh();
  assert.equal(await review(ai,q,KEY,save,answer(0.001,'PASS')),true);
});
