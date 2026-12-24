// The Jupiter key and the "Set-up" card: what is ready, what is missing and where to tap. Never a key itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {jupiter,setupView,keyCheckDue} from '../setup.mjs';
import {quotesFor} from '../engine.mjs';
import {desk,report} from '../desk.mjs';
import {book} from '../strategy.mjs';

const KEY='jup_test-0123456789',MINT='A'.repeat(43)+'B',src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
// A made-up Jupiter: answers by key. good = the key it knows; `keyless` = how it answers without one.
const jup=({good=KEY,keyless=200,withKey=200}={})=>{const seen=[];return {seen,api:async(url,o={})=>{const k=new Headers(o.headers).get('x-api-key');seen.push({url:String(url),key:k,o});
  const status=k===null?keyless:k===good?withKey:401;return {ok:status===200,status,json:async()=>({outAmount:'5000000',router:'metis'})};}};};
const feed={status:()=>({solUsd:60})};

test('J1. the key is cleaned like the wallet address: spaces, line ends and quotes around it go',()=>{
  for(const raw of [KEY,'  '+KEY+'\n','"'+KEY+'"','\u201c'+KEY+'\u201d',"'"+KEY+"' "])assert.equal(jupiter({raw}).key,KEY,JSON.stringify(raw));
  for(const raw of [undefined,'','  ','""']){const j=jupiter({raw});assert.equal(j.key,'');assert.equal(j.state(),'unset');}
  for(const raw of ['two words','a\nb','kéy']){const j=jupiter({raw});assert.equal(j.key,'',raw);assert.equal(j.state(),'broken');}
});
test('J2. paper price offers use the key, and only Jupiter ever gets it',async()=>{
  const s=jup(),j=jupiter({raw:KEY,api:s.api}),q=await quotesFor(feed,j.fetch)({mint:MINT},5);
  assert.ok(q.buy.price>0);assert.equal(s.seen.length,2);assert.ok(s.seen.every(x=>x.key===KEY));assert.equal(j.state(),'ok');
  for(const u of ['https://api.dexscreener.com/x','https://api.jup.ag.evil.test/x','http://api.jup.ag/x','https://x.test/?https://api.jup.ag/'])await j.fetch(u);
  assert.ok(s.seen.slice(2).every(x=>x.key===null));
});
test('J3. a key that Jupiter refuses does not stop the paper bot: the same question goes without it, and the key is not sent again',async()=>{
  const s=jup({good:'another'}),j=jupiter({raw:KEY,api:s.api}),ask=quotesFor(feed,j.fetch);
  assert.ok((await ask({mint:MINT},5)).sell.price>0);assert.equal(j.state(),'refused');assert.deepEqual(s.seen.map(x=>x.key),[KEY,null,null]);
  assert.ok(await ask({mint:MINT},5));assert.equal(s.seen.filter(x=>x.key).length,1);
});
test('J4. a busy key asks once more without it, and is still a good key; a failing Jupiter stays a failure',async()=>{
  let s=jup({withKey:429}),j=jupiter({raw:KEY,api:s.api});assert.ok(await quotesFor(feed,j.fetch)({mint:MINT},5));assert.notEqual(j.state(),'refused');
  s=jup({withKey:500,keyless:500});j=jupiter({raw:KEY,api:s.api});assert.equal(await quotesFor(feed,j.fetch)({mint:MINT},5),null);assert.notEqual(j.state(),'refused');assert.equal(s.seen.length,1,'not asked twice');
  j=jupiter({raw:KEY,api:async()=>{throw Error('down');}});assert.equal(await quotesFor(feed,j.fetch)({mint:MINT},5),null);assert.equal(j.state(),'unknown');
});
test('J5. without a key everything asks as before',async()=>{
  const s=jup(),j=jupiter({raw:'',api:s.api});assert.ok(await quotesFor(feed,j.fetch)({mint:MINT},5));assert.ok(s.seen.every(x=>x.key===null));assert.equal(j.state(),'unset');
  await j.check();assert.equal(s.seen.length,2,'nothing to check');
});
test('J6. the check at the start asks one price, never an order, and says what Jupiter thinks of the key',async()=>{
  for(const [o,want] of [[{},'ok'],[{good:'x'},'refused'],[{withKey:500},'unknown'],[{withKey:429},'unknown']]){
    const s=jup(o),j=jupiter({raw:KEY,api:s.api});await j.check();assert.equal(j.state(),want);assert.equal(s.seen.length,1);assert.match(s.seen[0].url,/^https:\/\/api\.jup\.ag\/price\/v3\?ids=So1/);assert.doesNotMatch(s.seen[0].url,/order|execute/);}
  const j=jupiter({raw:KEY,api:async()=>{throw Error('down');}});await j.check();assert.equal(j.state(),'unknown');
});
const all={running:true,ownerSet:true,ownerWhy:'',aiFrom:'server',aiWhy:'',jup:'ok',botWallet:'ok',tradingLive:true,gate:{ok:true,closes:200,net:4,reason:'ok'}};
const row=(id,o={})=>setupView({...all,...o}).find(r=>r.id===id);
test('S1. everything set: every line is done and nothing is asked',()=>{
  const rows=setupView(all);assert.deepEqual(rows.map(r=>r.id),['server','saved','owner','ai','jupiter','trades','real']);
  assert.ok(rows.every(r=>r.now==='done'&&!r.todo),JSON.stringify(rows));
});
test('S2. each missing thing says what to tap, by its real name in Render',()=>{
  assert.match(row('jupiter',{jup:'unset'}).todo,/Render.*Environment.*JUPITER_API_KEY/);assert.equal(row('jupiter',{jup:'unset'}).now,'todo');assert.match(row('jupiter',{jup:'unset'}).link,/^https:\/\/developers\.jup\.ag\//);
  assert.match(row('jupiter',{jup:'unset'}).say,/paper.*without it/i);assert.match(row('jupiter',{jup:'refused'}).say,/refused/);assert.match(row('jupiter',{jup:'broken'}).say,/space/);
  assert.equal(row('jupiter',{jup:'unknown'}).now,'wait');
  assert.match(row('ai',{aiFrom:null}).todo,/OPENROUTER_API_KEY/);assert.match(row('ai',{aiFrom:'desk'}).say,/lost/);assert.equal(row('ai',{aiFrom:'desk'}).now,'todo');
  assert.match(row('ai',{aiWhy:'Daily AI limit reached: no entry today'}).say,/Daily AI limit/);
  assert.match(row('owner',{ownerSet:false,ownerWhy:'OWNER_WALLET is not set'}).say,/OWNER_WALLET is not set/);
});
test('S3. the server line: closing the page is fine while it runs; stopped says how to start',()=>{
  assert.match(row('server').say,/close this page/);const off=row('server',{running:false});assert.equal(off.now,'todo');assert.match(off.say,/stopped/i);assert.match(off.todo,/round button/);
});
test('S4. the 200 paper trades come first: the real-money line stays locked and asks for nothing until then',()=>{
  const g={ok:false,closes:3,net:-1.2,reason:'Need 200 paper closes (have 3)'},t=row('trades',{gate:g}),r=row('real',{gate:g,botWallet:'unset',tradingLive:false,jup:'unset'});
  assert.equal(t.now,'wait');assert.match(t.say,/3 of 200/);assert.match(t.say,/-\$1\.20/);
  assert.equal(r.now,'wait');assert.match(r.say,/[Ll]ocked/);assert.match(r.say,/200/);assert.equal(r.todo,undefined,'nothing to set yet, so nobody puts a wallet key on the server too early');
  const lose={ok:false,closes:230,net:-5,reason:'Paper net after fees and AI cost is $-5.00, must be above $0'};assert.match(row('trades',{gate:lose}).say,/profit/);assert.match(row('real',{gate:lose}).say,/[Ll]ocked/);
});
test('S5. with the gate open it names only what is still missing for real money',()=>{
  const r=row('real',{botWallet:'unset',tradingLive:false});assert.equal(r.now,'todo');assert.match(r.todo,/BOT_WALLET_SECRET/);assert.match(r.todo,/TRADING_MODE/);assert.doesNotMatch(r.todo,/JUPITER/);
  assert.match(row('real',{jup:'refused'}).todo,/JUPITER_API_KEY/);assert.match(row('real',{botWallet:'broken'}).todo,/BOT_WALLET_SECRET.*not a valid key/);
  assert.match(row('real').say,/ready/i);assert.match(row('real').say,/lose/);
});
test('S6. the card never holds a key, and only the owner\'s page gets it',async t=>{
  const secret='S3cret-value-that-must-stay',setup=setupView({...all,jup:'refused',key:secret,raw:secret});assert.doesNotMatch(JSON.stringify(setup),/S3cret/);
  const LINK='test-admin-key-0123456789abcdef',{server,url}=await desk(0,()=>({...report(book(55),[]),setup}),()=>{},{hosted:true,adminKey:LINK});t.after(()=>server.close());
  const ask=h=>fetch(new URL('/status',url),{method:'POST',headers:h}).then(r=>r.json());
  assert.equal((await ask({})).setup,undefined);const link=(await ask({authorization:'Bearer '+LINK})).setup;assert.ok(link.length);assert.ok(!link.some(r=>r.id==='real'),'the shared link does not tell how far real money is');
});
test('S7. the worker uses the cleaned key everywhere, for paper offers too',()=>{
  const r=src('runner.mjs');assert.doesNotMatch(r.replace(/jupiter\(\{raw:env\.JUPITER_API_KEY\}\)/,''),/env\.JUPITER_API_KEY/);assert.match(r,/const quotesFor=feed=>jupiterQuotes\(feed,jup\.fetch\);/);
});
test('S8. while real money is on, the card says so first; it never says "off" or "locked" then',()=>{
  const g={ok:false,closes:3,net:-1.2};
  for(const real of ['usdc','sol'])for(const gate of [all.gate,g,null])for(const running of [true,false])for(const held of [true,false]){
    const o={real,held,running,gate},r=row('real',o),t=JSON.stringify(setupView({...all,...o}));assert.match(r.say,/^ON/,JSON.stringify(o));assert.match(r.say,real==='usdc'?/USDC/:/SOL/);assert.doesNotMatch(r.say,/[Ll]ocked|off until/);
    assert.equal(r.now,!running&&held?'todo':'done');if(!running&&held){assert.match(r.say,/nothing watches/);assert.match(r.todo,/press Start/i);}
    for(const id of running?['saved','server']:['saved']){const say=row(id,o).say;if(held)assert.match(say,/restart.*real money waits until you press Start/i,t);else{assert.match(say,/restart.*real money is off/i,t);assert.doesNotMatch(say,/waits until you press Start/);}}
  }
  assert.match(row('saved').say,/[Pp]aper/);assert.doesNotMatch(row('real').say,/^ON/);
});
test('S11. real USDC is on but the Jupiter key does not work: the card says that nothing can be sold, also after Start',()=>{
  for(const jup of ['unset','broken','refused'])for(const running of [true,false])for(const held of [true,false]){const r=row('real',{real:'usdc',jup,running,held});
    assert.equal(r.now,'todo');assert.match(r.say,/^ON \(real USDC\).*nothing can be bought or sold/);assert.equal(/coin or order is open/.test(r.say),held);assert.match(r.todo,/JUPITER_API_KEY.*Start/);}
  assert.equal(row('real',{real:'usdc',jup:'unknown',running:true}).now,'done');assert.equal(row('real',{real:'sol',jup:'unset',running:true}).now,'done','real SOL does not use Jupiter');
});
test('S12. the kill switch or the daily loss limit: the card says that nothing is bought',()=>{
  const r=row('real',{real:'usdc',running:true,noBuy:true});assert.match(r.say,/^ON \(real USDC\).*buys nothing now.*(kill switch|loss limit)/);assert.match(r.say,/sold/);
  const s=row('real',{real:'sol',running:true,noBuy:true});assert.match(s.say,/^ON \(real SOL\).*buys nothing now.*loss limit/);
  assert.match(src('runner.mjs'),/noBuy:botOn\?!!\(state\.bot\.kill\|\|state\.bot\.halted\):live&&!!\(state\.live\.halted\|\|state\.live\.day===day\(\)&&state\.live\.daily<=-0\.006\)/);
});
test('S13. a stopped bot stays stopped after a restart: no line says that it will trade on paper then',()=>{
  for(const real of ['usdc','sol']){const text=run=>setupView({...all,real,running:run,held:false}).map(r=>r.say).join(' ');assert.doesNotMatch(text(false),/trades on paper/);assert.match(text(false),/real money is off\./);assert.match(text(true),/real money is off and the bot trades on paper/);}
});
test('S14. the private link reads the same Set-up lines with and without an open real coin: only the owner wallet may know',async t=>{
  const LINK='test-admin-key-0123456789abcdef',see=async held=>{const d=await desk(0,()=>({...report(book(55),[]),running:true,message:'x',bot:{on:true},setup:setupView({...all,real:'usdc',running:true,held})}),()=>{},{hosted:true,adminKey:LINK});t.after(()=>d.server.close());
    const r=await fetch(new URL(d.url).origin+'/status',{method:'POST',headers:{authorization:'Bearer '+LINK}});return (await r.json()).setup;};
  const a=await see(true);assert.deepEqual(a,await see(false));assert.ok(a.length>3);assert.doesNotMatch(JSON.stringify(a),/real money (waits|is off)/);
});
test('S9. a lowered limit is called lowered: the card says "passed" only for the full test',()=>{
  const low=(closes,net,ok)=>({gate:{ok,closes,net,reason:'x'},lowered:20});
  const few=low(3,-1.2,false);assert.match(row('trades',few).say,/3 of 200 /,'the test itself is always the full one');assert.match(row('real',few).say,/[Ll]ocked.*after 20 .*you set/);
  for(const x of [low(20,-7.5,true),{...low(0,0,true),lowered:0},low(230,-5,true)]){assert.notEqual(row('trades',x).now,'done');assert.doesNotMatch(JSON.stringify(row('trades',x)),/passed|lowered|you set/,'the shared link reads this line');assert.doesNotMatch(row('trades',x).say,/before real money can open/,'with an own limit that is not true');
    for(const w of ['unset','ok']){const r=row('real',{...x,botWallet:w});assert.match(r.say,/limit you set/);assert.match(r.say,/not passed/);}}
  assert.equal(row('trades',low(200,4,true)).now,'done');assert.match(row('trades',{gate:null}).say,/0 of 200/);
});
test('S15. a working AI key is never shown like a mistake: it says that it works, and one step to keep it',()=>{
  const r=row('ai',{aiFrom:'desk',aiWorks:true});assert.equal(r.now,'todo');assert.equal(r.tag,'WORKS');assert.match(r.say,/^Your key is right and works\./);assert.match(r.say,/lost/);assert.match(r.todo,/To keep it.*OPENROUTER_API_KEY/);
  assert.equal(row('ai',{aiFrom:'desk'}).tag,'IN USE','not proven yet, and nothing is wrong either');assert.ok(!row('ai',{aiFrom:'desk',aiWorks:true,aiWhy:'refused',aiStatus:401}).tag);assert.ok(!row('ai',{aiFrom:null}).tag);
  assert.match(row('ai',{aiFrom:'server',aiWorks:true}).say,/^Works\. Saved on the server/);assert.match(row('ai',{aiFrom:'desk',aiWorks:true,aiWhy:'Daily AI limit reached: no entry today'}).say,/Daily AI limit reached/,'both things are said');
  assert.equal(row('ai',{aiFrom:null,aiBroken:true}).now,'todo');assert.match(row('ai',{aiFrom:null,aiBroken:true}).say,/cannot be a key/);
});
test('S10. an AI key that is refused or has no credit is something to do, and the pill counts it; a busy AI and the day limit are not',()=>{
  const ai=o=>row('ai',o);
  for(const s of [401,403]){assert.equal(ai({aiWhy:'refused',aiStatus:s}).now,'todo');assert.match(ai({aiWhy:'refused',aiStatus:s}).todo,/OPENROUTER_API_KEY/);}
  assert.equal(ai({aiWhy:'no credit',aiStatus:402}).now,'todo');assert.match(ai({aiWhy:'no credit',aiStatus:402}).todo,/credit.*openrouter\.ai/i);assert.doesNotMatch(ai({aiWhy:'no credit',aiStatus:402}).todo,/API_KEY/);
  for(const s of [429,500,null])assert.equal(ai({aiWhy:'busy',aiStatus:s}).now,'wait');assert.equal(ai({aiWhy:'',aiStatus:401}).now,'done');
  assert.match(ai({aiFrom:null}).say,/paper bot buys nothing/);assert.match(ai({aiFrom:null,real:'usdc'}).say,/real-money bot does not ask the AI/i);assert.equal(ai({aiFrom:null,aiUsed:false}).now,'done');assert.doesNotMatch(ai({aiFrom:null,aiUsed:false}).say,/buys nothing/);
});
test('J7. a moment in which Jupiter says no to everybody does not brand a good key; a really refused key can come back',async()=>{
  const s=jup({withKey:403,keyless:403}),j=jupiter({raw:KEY,api:s.api});assert.equal((await j.fetch('https://api.jup.ag/x')).status,403);assert.notEqual(j.state(),'refused');
  let good=false;const k=jupiter({raw:KEY,api:async(u,o)=>{const key=new Headers(o?.headers).get('x-api-key'),ok=!key||good;return {ok,status:ok?200:401};}});
  await k.fetch('https://api.jup.ag/x');assert.equal(k.state(),'refused');good=true;await k.check();assert.equal(k.state(),'ok');good=false;await k.check();assert.equal(k.state(),'refused');
});
test('J8. when the key is asked again: soon while it is not known or refused, each hour while it works, and never on a server armed for real money that waits for Start',()=>{
  const at=(state,mins,o={})=>keyCheckDue({state,mins,live:false,running:false,...o});
  for(const s of ['unknown','refused']){assert.equal(at(s,5),true);assert.equal(at(s,0),true);}assert.equal(at('ok',5),false);assert.equal(at('ok',60),true);for(const s of ['unset','broken'])assert.equal(at(s,60),false);
  assert.equal(at('unknown',5,{live:true}),false);assert.equal(at('unknown',0,{live:true,running:true}),false,'not in the first moment of a start');assert.equal(at('unknown',5,{live:true,running:true}),true);
});
