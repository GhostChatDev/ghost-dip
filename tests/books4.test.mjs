// Review points: the desk reads the log the real roles.ask writes; an older state gets a shadow book that starts now;
// the paper book's quote is asked after the review, and a failed quote never fails both books.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ask} from '../roles.mjs';
import {book} from '../strategy.mjs';
import {report} from '../desk.mjs';

const mint='G'.repeat(40)+'pump';
const ok=body=>({ok:true,json:async()=>body});
const reply=word=>ok({usage:{cost:0.001,prompt_tokens:20,completion_tokens:1},choices:[{finish_reason:'stop',message:{content:word}}]});
const q={mint,name:'Coin',cap:10000,buys:30,sells:5,change:10,volume:900};

test('U1. the desk counts a trade the real roles.ask approved (its own log rows carry pass and at)',async()=>{
  const ai={spent:0,log:[]};
  await ask(ai,'research',q,'key',()=>{},async()=>reply('CLEAR'));
  await ask(ai,'decision',q,'key',()=>{},async()=>reply('BUY'));
  assert.equal(ai.log.at(-1).pass,true);
  assert.equal(typeof ai.log.at(-1).at,'number');
  const b=book(55),t=Date.now()+50;
  b.log.push({time:t,mode:'paper',side:'buy',mint,qty:10,price:1,fee:0.1,reason:'x'},{time:t+1000,mode:'paper',side:'sell',mint,qty:10,price:2,fee:0.1,reason:'x'});
  b.cash=55+9.8;
  const r=report(b,[],null,null,[],[],null,ai.log);
  assert.equal(r.books.ai.closed,1,'the approved trade is in the AI book');
  assert.ok(Math.abs(r.books.ai.aiCost-0.002)<1e-9,'both real costs are counted');
  const no={spent:0,log:[]};
  await ask(no,'decision',q,'key',()=>{},async()=>reply('WAIT'));
  assert.equal(no.log.at(-1).pass,false);
  assert.equal(report(b,[],null,null,[],[],null,no.log).books.ai.closed,0,'a real WAIT keeps the trade out of the AI book');
});

test('U2. an older saved state gets a shadow book at start, and the AI book counts only from then',()=>{
  const src=fs.readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');
  assert.match(src,/if\(!state\.rules\)\{state\.rules=book\(initial\);state\.rules\.since=Date\.now\(\);\}/,'migration at start, also for an existing state.json');
  const live=book(55),shadow=book(55),t=Date.now()-10000;
  shadow.since=t+5000;
  live.log.push({time:t,mode:'paper',side:'buy',mint,qty:10,price:1,fee:0.1,reason:'x'},{time:t+1000,mode:'paper',side:'sell',mint,qty:10,price:2,fee:0.1,reason:'x'});
  live.cash=55+9.8;
  const aiLog=[{at:t-1,mint,cost:0.002,pass:true}];
  const r=report(live,[],null,null,[],[],null,aiLog,shadow);
  assert.equal(r.books.ai.closed,0,'a trade from before the shadow book began is not counted in only one book');
  assert.equal(r.books.ai.aiCost,0,'and neither is AI cost from before');
});

test('U3. runner: the paper book runs first and keeps its own quote call; the shadow reuses only a good quote',()=>{
  const src=fs.readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');
  const live=src.indexOf('result=await scanPaper('),shadow=src.indexOf('await decide({b:state.rules');
  assert.ok(live>0&&shadow>live,'scanPaper (and its AI review) finishes before the shadow book decides');
  assert.match(src,/hit\?\.buy&&hit\?\.sell\?hit:qf\(q,usd\)/,'a missing or failed quote is asked again, not shared');
  assert.doesNotMatch(src,/if\(!memo\.has/,'no quote is cached before the review');
});
