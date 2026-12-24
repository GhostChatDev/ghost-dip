// The Jupiter key and the "Set-up" card: what is ready, what is missing and where to tap. Never a key itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {jupiter,setupView} from '../setup.mjs';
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
