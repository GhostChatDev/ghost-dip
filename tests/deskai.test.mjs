// Step 4: the Desk shows each AI decision and its reason, today's AI spend with its limit, why no entry is possible
// (AI off or failed), and no AI model names. Data only: no paid call.
import test from 'node:test';
import assert from 'node:assert/strict';
import {desk,report} from '../desk.mjs';
import {book} from '../strategy.mjs';

const mint='A'.repeat(44);
const page=async t=>{const {server,url}=await desk(0,()=>({}),()=>{});t.after(()=>server.close());return (await fetch(new URL('/',url).href)).text();};

test('the report carries the AI decision reasons, today spend, the limit and why entries are blocked',()=>{
  const log=[{mint,role:'risk',said:'NO',pass:false,reason:'The entry does not fit the stake, stop or daily loss limit',cost:0.002,at:Date.now()}];
  const r=report(book(55),[],null,null,[],[],null,log,null,true,{spent:0.002,limit:0.5,why:'',on:true});
  assert.equal(r.aiSpent,0.002,'today spend');
  assert.equal(r.aiLimit,0.5,'the daily limit');
  assert.equal(r.aiOn,true);
  assert.equal(r.roles[0].reason,log[0].reason,'the decision keeps its reason');
  const off=report(book(55),[],null,null,[],[],null,[],null,false,{spent:0.1,limit:0.5,why:'AI is off: no key on the server',on:false});
  assert.equal(off.aiWhy,'AI is off: no key on the server');
});

test('the page reads the AI spend, limit, why and decision reasons from the status',async t=>{
  const html=await page(t);
  for(const s of ['s.aiSpent','s.aiLimit','s.aiWhy','s.aiOn','.reason','AI spent today'])assert.ok(html.includes(s),'the page uses '+s);
});

test('no AI model names on the page',async t=>{
  const html=await page(t);
  for(const bad of ['Grok','DeepSeek','grok','deepseek','x-ai'])assert.ok(!html.includes(bad),bad+' is not on the page');
});

test('the page never says "rules only" when the AI is on',async t=>{
  const html=await page(t);
  assert.ok(!/rules only/i.test(html),'no rules-only wording on the hosted desk');
});
