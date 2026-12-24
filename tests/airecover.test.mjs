// The hosted AI comes back by itself. A failed call still means NO buy, and its unknown cost is still booked, but one failure, a used-up
// day or a wrong key must never keep the AI off for ever: the hosted desk has no terminal to type `ai clear` in.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync,sign} from 'node:crypto';
import * as S from '../strategy.mjs';
import {ROLES,ask,aiState,aiStartLimit,aiRoom,aiDay} from '../roles.mjs';
import {b58enc} from '../auth.mjs';
const MIN=6e4,mint='A'.repeat(44),q={mint,cap:11000,buys:40,sells:9,change:12,volume:3000},KEY='made-up-ai-key-0123456789';
const fresh=x=>({spent:0,total:0,limit:0.5,day:aiDay(),pending:null,off:false,log:[],...x});
const good=async(u,o)=>{const m=JSON.parse(o.body).messages[0].content,r=ROLES.find(x=>m.startsWith(x.job));return {ok:true,status:200,json:async()=>({usage:{cost:0.001},choices:[{finish_reason:'stop',message:{content:r.word}}]})};};
const bad=status=>async()=>({ok:false,status,json:async()=>({})}),dead=async()=>{throw Error('timeout');};
const run=(ai,api)=>S.gate(ai,KEY,()=>{},()=>aiState(ai,KEY).ok,api,true)(q);
test('R1. a time-out or server error: no buy, its cost booked high, asked again after a minute, longer each time, never more than 10',async()=>{
  for(const api of [dead,bad(500)]){
    const ai=fresh();assert.equal(await run(ai,api),false);assert.match(aiState(ai,KEY).why,/did not answer.*tries again/i);
    const t=Date.now();assert.equal(S.aiRetry(ai,{now:t+0.5*MIN}),false);assert.equal(await run(ai,good),false,'still no buy while it waits');
    assert.equal(S.aiRetry(ai,{now:t+MIN+1000}),true);assert.equal(ai.spent,0.05,'a web search may have cost more than a cent');assert.equal(await run(ai,good),true,'and then it works again');
    let last=0;for(let i=0;i<8;i++){ai.off=false;await run(ai,api);const w=ai.wait.until-Date.now();assert.ok(w>=last-50&&w<=10*MIN);last=w;S.aiRetry(ai,{now:ai.wait.until});}
    assert.ok(last>9*MIN);
  }
});
test('R2. a refusal by OpenRouter costs nothing: a wrong key, no credit and "too many" are named, and nothing is booked',async()=>{
  for(const [status,re] of [[401,/key/i],[402,/credit/i],[403,/key/i],[429,/busy/i]]){
    const ai=fresh();assert.equal(await run(ai,bad(status)),false);assert.match(aiState(ai,KEY).why,re);assert.equal(ai.pending,null);
    assert.equal(S.aiRetry(ai,{now:ai.wait.until}),true);assert.equal(ai.spent,0);assert.equal(await run(ai,good),true);
  }
});
test('R3. the daily limit holds while the AI keeps failing',async()=>{
  const ai=fresh();let calls=0;for(let i=0;i<200;i++){await run(ai,async()=>{calls++;throw Error('timeout');});S.aiRetry(ai,{now:Date.now()+20*MIN});}
  assert.ok(calls<=10,calls+' calls');assert.ok(ai.spent<=0.5001);assert.match(aiState(ai,KEY).why,/Daily AI limit/);
});
test('R4. the AI gets time to answer: 30 seconds for the web search, 20 for the others; other services keep 8',async()=>{
  const ms=[],old=AbortSignal.timeout;AbortSignal.timeout=n=>{ms.push(n);return old.call(AbortSignal,n);};
  try{const ai=fresh();await ask(ai,'research',q,KEY,()=>{},good);await ask(ai,'risk',q,KEY,()=>{},good);await S.request('https://x.example',{},async()=>({ok:true,json:async()=>1}));}finally{AbortSignal.timeout=old;}
  assert.deepEqual(ms,[30000,20000,8000]);
});
test('R5. a yes with a full stop or bold marks is a yes; anything else is still a no',async()=>{
  const say=async w=>{const ai=fresh();return ask(ai,'research',q,KEY,()=>{},async()=>({ok:true,json:async()=>({usage:{cost:0},choices:[{finish_reason:'stop',message:{content:w}}]})}));};
  for(const w of ['CLEAR.','**CLEAR**','"clear"',' Clear! '])assert.equal(await say(w),true,w);
  for(const w of ['NOT CLEAR','CLEAR RISK','UNCLEAR','RISK.','','.','CLEAR, but RISK'])assert.equal(await say(w),false,w);
});
test('R6. a daily limit of 0 means no paid calls at all',async()=>{
  const ai=fresh();assert.equal(aiStartLimit(ai,{AI_DAILY_USD:'0'}),0);assert.ok(aiRoom(ai)<0.01);let calls=0;assert.equal(await run(ai,async()=>{calls++;return good();}),false);assert.equal(calls,0);
  assert.equal(aiStartLimit(ai,{AI_DAILY_USD:''}),0.5);
});
const pair=generateKeyPairSync('ed25519'),address=b58enc(pair.publicKey.export({format:'der',type:'spki'}).subarray(-32)),LINK='test-admin-key-0123456789abcdef'; // made up
const worker=async(t,ai,env={})=>{
  const dir=mkdtempSync(join(tmpdir(),'gd-air-'));writeFileSync(join(dir,'state.json'),JSON.stringify({paper:S.book(55),live:S.book(0),ai}));
  const child=spawn(process.execPath,['--import','data:text/javascript,globalThis.fetch=async()=>{throw Error("no network in this test")}','runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),
    env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_LOCK_FILE:join(tmpdir(),'gd-air-'+process.pid+'-'+Math.random()+'.lock'),GHOST_DATA_DIR:dir,PORT:'0',GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_AI:'on',TRADING_MODE:'paper',GHOST_ADMIN_KEY:LINK,OWNER_WALLET:address,OPENROUTER_API_KEY:KEY,...env}});
  t.after(()=>{child.kill('SIGKILL');rmSync(dir,{recursive:true,force:true});});let out='';
  const port=await new Promise((ok,no)=>{const timer=setTimeout(()=>no(Error('no desk: '+out)),10000),read=d=>{out+=d;const m=out.match(/Hosted desk on port (\d+)/);if(m){clearTimeout(timer);ok(m[1]);}};child.stdout.on('data',read);child.stderr.on('data',read);child.on('exit',()=>no(Error('ended: '+out)));});
  const post=async(path,tok,body)=>(await fetch('http://127.0.0.1:'+port+path,{method:'POST',headers:tok?{authorization:'Bearer '+tok}:{},body:body&&JSON.stringify(body)})).json();
  const c=await post('/auth/challenge'),{token}=await post('/auth/login',null,{address,nonce:c.nonce,signature:b58enc(sign(null,Buffer.from(c.message),pair.privateKey))});
  return {post,token,status:()=>post('/status',token),saved:()=>JSON.parse(readFileSync(join(dir,'state.json'),'utf8')).ai};
};
test('R7. the real worker: a restart frees an AI that an old failed call had locked',async t=>{
  const w=await worker(t,fresh({pending:{at:Date.now()-9e6,mint,model:'x',role:'research'},off:true,spent:0.02,total:0.02})),s=await w.status();
  assert.equal(s.aiOn,true);assert.equal(s.aiWhy??'','');assert.equal(w.saved().pending,null);assert.equal(w.saved().spent,0.07,'the unknown cost is booked');
});
test('R8. the real worker started on a used-up day: it says so, and the AI is on for the next day',async t=>{
  const w=await worker(t,fresh({spent:0.5,total:0.5})),s=await w.status();assert.equal(s.aiOn,true);assert.match(s.aiWhy,/Daily AI limit/);
  const r=await w.post('/aikey',w.token,{key:'sk-or-made-up-key-0123456789'});assert.equal(r.ok,true);assert.equal((await w.status()).aiKeyFrom,'desk','accepted means kept');
});
test('R9. the real worker: a wrong key added on the desk replaces nothing for ever; a new key is taken at once after a failure',async t=>{
  const w=await worker(t,fresh({off:true,wait:{until:Date.now()+6e5,why:'x'}}),{OPENROUTER_API_KEY:''});assert.match((await w.status()).aiWhy,/no key/i);
  await w.post('/aikey',w.token,{key:'sk-or-made-up-key-0123456789'});const s=await w.status();assert.equal(s.aiOn,true);assert.equal(s.aiWhy??'','');
});
test('R10. a coin the AI said no to rests and the next coin gets its turn; the rules-only book is not held back',async()=>{
  const {scanBoth}=await import('../engine.mjs'),A='B'.repeat(44),B='C'.repeat(44),row=(m,buys)=>({mint:m,cap:11000,buys,sells:9,change:12,volume:3000,price:1.01e-5,native:1e-7,at:Date.now(),fetchedAt:Date.now(),priceAt:Date.now(),dex:'pumpfun',liq:9000});
  const seen=()=>Object.fromEntries([A,B].map(m=>[m,{price:1e-5,at:Date.now()-5000}])),paper={...S.book(55),seen:seen()},shadow={...S.book(55),seen:seen()},asked=[],ticks=[],feed={quotes:()=>[row(A,60),row(B,40)],quote:m=>row(m,m===A?60:40),safetyOf:()=>({creatorSold:false,topShare:.1,buyers30:20}),status:()=>({})};
  await scanBoth({b:paper,shadow,feed,dex:[],feedUp:true,paperSafety:true,rec:{record:(t,d)=>ticks.push(d)},approve:async x=>{asked.push(x.mint);return true;},resting:m=>m===A?'rests':null});
  assert.deepEqual(asked,[B],'only the second coin is asked about');assert.deepEqual(ticks[0].rested,[A],'replay knows it rested');assert.deepEqual(ticks[0].skipped,[],'and that the rules-only book was free to buy it');assert.ok(!ticks[0].safetyChecks.some(c=>c.mint===A&&!c.ok));assert.ok(!paper.pos||paper.pos.mint===B);assert.notEqual(shadow.pos?.mint,B,'the rules-only book still takes its own first coin');
  assert.equal(S.restMs('research'),6e5);assert.equal(S.restMs('decision'),18e4);
});

test('R11. an unknown cost is booked at the most that step ever cost, never less than 5 cents for a web search and 2 for the others',()=>{
  const cost=(role,log=[])=>{const ai=fresh({pending:{at:0,role},off:true,log});S.aiRetry(ai,{boot:true});return ai.spent;};
  assert.equal(cost('research'),.05);assert.equal(cost('risk'),.02);assert.equal(cost(undefined),.05);assert.equal(cost('research',[{role:'research',cost:.09},{role:'risk',cost:.3}]),.09);
});
test('R12. only the key that was refused is dropped: a new one saved while the old answer was on its way is kept',()=>{
  const wait={status:401};assert.equal(S.refusedKey({wait},'desk-key','desk-key','server-key'),true);
  assert.equal(S.refusedKey({wait},'new-key','old-key','server-key'),false);assert.equal(S.refusedKey({wait},'new-key','server-key','server-key'),false,'the server key was the wrong one');
  assert.equal(S.refusedKey({wait},'desk-key','desk-key',''),false,'nothing to fall back on');assert.equal(S.refusedKey({wait:{status:500}},'k','k','s'),false);assert.equal(S.refusedKey({},null,null,'s'),false);
});
test('R13. replay: a coin that rested for the AI is still open to the rules-only book, and closed to the book in use',async()=>{
  const {skipOf}=await import('../engine.mjs'),d={safetyChecks:[{mint:'a',ok:false},{mint:'b',ok:true},{mint:'b',ok:false}],skipped:['c'],rested:['r']};
  assert.deepEqual([...skipOf(d,'Rules',true)],['a','c']);assert.deepEqual([...skipOf(d,'Rules+AI',true)],['a','c','r']);assert.deepEqual([...skipOf(d,'default',false)],['a','c','r']);assert.deepEqual([...skipOf({},'x',false)],[]);
});
