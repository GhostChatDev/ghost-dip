// "Show my trades to visitors": the owner's switch. On, a visitor watches the paper trades, or the real ones with their receipts while real money is on,
// sees the owner's public address and can do nothing. Off, a visitor gets nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createAuth,b58enc} from '../auth.mjs';
import {desk,report} from '../desk.mjs';
import {watchView,watchGraph} from '../watch.mjs';
import {learnView} from '../learn.mjs';
import {setupView} from '../setup.mjs';

const p=generateKeyPairSync('ed25519'),me=b58enc(p.publicKey.export({format:'der',type:'spki'}).subarray(-32)),LINK='test-admin-key-0123456789abcdef',now=Date.now();
const HELD='H'.repeat(44),SOLD='S'.repeat(44),SEEN='N'.repeat(44),FRIEND='F'.repeat(44),BOT='B'.repeat(44);
const log=[{time:now-9e5,mode:'paper',side:'buy',mint:SOLD,qty:100,price:.049,fee:.1,reason:'rising momentum'},{time:now-6e5,mode:'paper',side:'sell',mint:SOLD,qty:100,price:.0621,fee:.13,reason:'profit'},{time:now-6e4,mode:'paper',side:'buy',mint:HELD,qty:100,price:.049,fee:.1,reason:'rising momentum'}];
const paper={cash:91.08,pos:{mint:HELD,qty:100,price:.049,cost:5,time:now-6e4},log,day:'x',daily:1.08};
// Something to hide in every place.
const snap=(over={})=>({...report(paper,[{mint:HELD,cap:9e3,price:.0539,native:1,buys:20,sells:2,change:9,volume:900,at:now,priceAt:now},{mint:SEEN,cap:9e3,price:1,buys:20,sells:2,change:9,volume:900,at:now}],null,{text:'secret-scan',at:now},[],[{name:'Alice',address:FRIEND}],null,[{mint:SEEN,role:'decision',said:'no',pass:false,reason:'ai-reason',cost:.0123,at:now}]),
  learn:learnView({paper:{log},ai:{log:[]}}),running:true,runFor:3725,at:now,message:'secret-message',plain:'Running. secret-plain OPENROUTER_API_KEY',whyNot:'secret-why',ai:.0123,mode:'paper',practice:'secret-practice',smart:{on:true,list:[{name:'Alice',address:FRIEND}],max:20},
  setup:setupView({running:true,ownerSet:true,aiFrom:'server',jup:'ok',botWallet:'unset',tradingLive:false,gate:null,pw:'ok'}),bot:{on:false,armed:true,address:BOT,funds:{usdc:12.3456}},botWallet:[12.3456],balanceSol:3.21,portfolio:{receipts:[{mint:BOT}]},show:true,...over});
const SECRET=[SEEN,FRIEND,BOT,'Alice','secret','ai-reason','12.3456','3.21','0.0123','OPENROUTER','BOT_WALLET','JUPITER'];
async function site(t,{show=()=>true,make=snap,password}={}){
  const calls=[],auth=createAuth({owner:me,password});let made=0;
  const d=await desk(0,()=>{made++;return make();},(c,x)=>{calls.push([c,x]);return c==='show'?{ok:true,say:'done'}:undefined;},{hosted:true,adminKey:LINK,auth,show,publicWallet:me,portfolio:(range,owner)=>({range,points:[{t:now,total:96}],start:100,now:96,change:-4,changePct:-4,high:100,low:96,maxDrawdownPct:4,trades:[{mint:SEEN}],position:{mint:HELD},...(owner?{bot:{points:[]}}:{})}),usdc:{owner:me,wc:null,view:()=>({spent:3.21})}});
  t.after(()=>d.server.close());const base=new URL(d.url).origin,origin='https://'+new URL(base).host;
  const c=await (await fetch(base+'/auth/challenge',{method:'POST'})).json(),{token}=await (await fetch(base+'/auth/login',{method:'POST',body:JSON.stringify({address:me,nonce:c.nonce,signature:b58enc(sign(null,Buffer.from(c.message),p.privateKey)),password})})).json();
  const ask=(path,tok,body,o=origin)=>fetch(base+path,{method:'POST',headers:{...(tok?{authorization:'Bearer '+tok}:{}),origin:o},body:body&&JSON.stringify(body)});
  return {base,ask,token,calls,made:()=>made,get:(path,tok)=>fetch(base+path,{headers:tok?{authorization:'Bearer '+tok}:{}})};
}
test('V1. a visitor sees the paper trades: money, open coins and finished trades, and not one other thing',()=>{
  const v=watchView(snap(),{wallet:me});assert.deepEqual(Object.keys(v).sort(),['at','cash','closed','coins','curve','losses','net','open','real','runFor','running','say','start','today','trades','viewer','wallet','wins']);assert.equal(v.real,null);
  assert.equal(v.viewer,'watch');assert.equal(v.cash,91.08);assert.equal(v.closed,1);assert.deepEqual(Object.keys(v.coins[0]).sort(),['cost','mint','move','open','price','time']);assert.equal(v.coins[0].mint,HELD);assert.ok(Math.abs(v.coins[0].move-10)<1e-9);
  assert.deepEqual(Object.keys(v.trades[0]).sort(),['cost','in','mint','net','out','pct','why']);assert.equal(v.trades[0].mint,SOLD);assert.match(v.trades[0].why,/target/);assert.match(v.say,/practice money/i);assert.match(v.say,/1 coin/);
  const text=JSON.stringify(v);for(const w of SECRET)assert.ok(!text.includes(w),w);
});
const SIG='5'.repeat(88),SIG2='4'.repeat(88);
const usdcBot={on:true,armed:true,address:BOT,funds:{usdc:12.3456,sol:.0777},gate:{reason:'secret-gate'},kill:false,spent:3,pos:{mint:HELD,qty:5e4,cost:1,price:2e-5,time:now-6e4},pending:{mint:SEEN,signature:'secret-pending'},closed:1,wins:1,losses:0,net:.1819,curve:[0,.1819],failed:4,
  log:[{time:now-6e4,side:'buy',mint:HELD,qty:5e4,usdc:1,price:2e-5,fee:.0005,pnl:null,reason:'secret-reason',signature:SIG2},{time:now-6e5,side:'sell',mint:SOLD,qty:5e4,usdc:1.1819,price:2e-5,fee:.0005,pnl:.1819,reason:'profit',signature:SIG}]};
const solBook={closed:1,wins:0,net:-.001,fees:.0001,curve:[0,-.001],halted:false,daily:-.001,limits:{perTradeSol:.005},receipts:[{time:now-6e5,side:'sell',mint:SOLD,qty:9,sol:.004,fee:.0001,signature:SIG,reason:'stop'}]};
test('V9. real SOL: every sale says what it earned or lost, so a loss never looks like a win',async()=>{
  const {portfolio}=await import('../mode.mjs'),f=(side,sol,i)=>({mode:'live',side,mint:SOLD,qty:9,sol,fee:.0001,time:now-9e5+i*1e5,signature:SIG});
  const v=watchView(snap({mode:'live',liveWallet:me,positions:[],portfolio:portfolio({log:[f('buy',.005,0),f('sell',.0031,1),f('buy',.005,2),f('sell',.0071,3)]})}),{wallet:me});
  assert.deepEqual(v.trades.map(t=>[t.side,t.pnl]),[['sell',.0021],['buy',null],['sell',-.0019],['buy',null]]);
});
test('V2. with real money on, a visitor sees the real trades, each with its receipt on the blockchain, and the wallet that trades; never the paper numbers beside them',()=>{
  let v=watchView(snap({bot:usdcBot}),{wallet:me});assert.equal(v.real,'USDC');assert.equal(v.trader,BOT);assert.equal(v.wallet,me);assert.match(v.say,/^REAL money/);assert.match(v.say,/1 coin/);
  assert.deepEqual(v.trades,[{time:now-6e4,side:'buy',mint:HELD,amount:1,pnl:null,signature:SIG2},{time:now-6e5,side:'sell',mint:SOLD,amount:1.1819,pnl:.1819,signature:SIG}]);assert.equal(v.net,.1819);assert.equal(v.closed,1);assert.deepEqual(v.curve,[0,.1819]);assert.deepEqual(v.coins,[{mint:HELD,time:now-6e4,cost:1,move:null,open:null}]);
  for(const w of [...SECRET.filter(x=>x!==BOT&&x!=='0.0123'),'0.0777','91.08','secret-pending'])assert.ok(!JSON.stringify(v).includes(w),w);assert.ok(!('cash' in v)&&!('start' in v));
  v=watchView(snap({mode:'live',portfolio:solBook,liveWallet:FRIEND,positions:[]}),{wallet:me});assert.equal(v.real,'SOL');assert.equal(v.trader,FRIEND);assert.deepEqual(v.trades,[{time:now-6e5,side:'sell',mint:SOLD,amount:.004,pnl:null,signature:SIG}]);assert.equal(v.net,-.001);assert.deepEqual(v.coins,[]);assert.ok(!JSON.stringify(v).includes('91.08'));
  assert.equal(watchView(snap({bot:{...usdcBot,log:[{...usdcBot.log[0],signature:'javascript:alert(1)'}]}})).trades[0].signature,null,'only a real signature becomes a link');
});
test('V2b. stopped, empty or broken: it says so and never fails; the public address is shown only when it is one',()=>{
  assert.equal(watchView(null),null);assert.match(watchView(snap({running:false})).say,/stopped/i);assert.deepEqual(watchView(snap({learn:undefined,positions:undefined,curve:undefined})).coins,[]);
  assert.equal(watchView(snap(),{wallet:me}).wallet,me);for(const w of [undefined,'',me+'x'.repeat(30),'no address','S3cret '.repeat(8)])assert.equal(watchView(snap(),{wallet:w}).wallet,null);
  assert.match(watchView(snap({bot:{...usdcBot,pos:null,log:[],closed:0,wins:0,net:0,curve:[0]},running:false})).say,/REAL money.*stopped/);
});
test('V3. the server: off means the empty page as before, on means the watch view, for a wrong key too',async t=>{
  let on=false;const s=await site(t,{show:()=>on}),EMPTY={viewer:'public',wc:null,bot:null,botWallet:null,botBooks:null};
  assert.deepEqual(await (await s.ask('/status')).json(),EMPTY);assert.equal(s.made(),0);assert.deepEqual(await (await s.get('/portfolio?range=1d')).json(),{viewer:'public'});
  on=true;for(const tok of [undefined,'wrong-key-wrong-key-wrong-key-00']){const text=await (await s.ask('/status',tok)).text();assert.equal(JSON.parse(text).viewer,'watch');for(const w of SECRET)assert.ok(!text.includes(w),w);}
  const g=await (await s.get('/portfolio?range=1d')).json();assert.deepEqual(Object.keys(g).sort(),['change','changePct','high','low','maxDrawdownPct','now','points','range','start','viewer']);assert.equal(g.viewer,'watch');
  on=false;assert.deepEqual(await (await s.ask('/status')).json(),EMPTY,'switched off: gone at once, also from what was kept ready');
  for(const o of [{mode:'live',portfolio:solBook,liveWallet:FRIEND},{bot:usdcBot}]){const r=await site(t,{make:()=>snap(o)}),v=await (await r.ask('/status')).json();assert.equal(v.viewer,'watch');assert.equal(v.trades[0].signature,o.bot?SIG2:SIG);assert.equal(v.wallet,me);
    assert.deepEqual(await (await r.get('/portfolio?range=1d')).json(),{viewer:'public'},'the value line is the paper one: not beside real money');}
  for(const o of [{mode:'live',portfolio:solBook},{bot:usdcBot}]){const r=await site(t,{show:()=>false,make:()=>snap(o)});assert.deepEqual(await (await r.ask('/status')).json(),EMPTY);}
});
test('V4. a visitor can only look: every button of the desk is refused',async t=>{
  const s=await site(t);for(const path of ['/start','/stop','/mode','/bot','/kill','/unkill','/smart','/aikey','/show','/auth/logout','/usdc/start','/usdc/submit'])assert.equal((await s.ask(path,undefined,{on:true,key:'x'.repeat(30)})).status,403,path);
  assert.deepEqual(s.calls,[]);
});
test('V5. only the owner\'s wallet turns the switch: not the shared link, not another site, not a wrong word',async t=>{
  const s=await site(t);assert.equal((await s.ask('/show',LINK,{on:true})).status,403);assert.equal((await s.ask('/show',s.token,{on:true},'https://evil.test')).status,403);
  for(const on of ['yes',1,null,undefined])assert.equal((await s.ask('/show',s.token,{on})).status,400);assert.deepEqual(s.calls,[]);
  assert.deepEqual(await (await s.ask('/show',s.token,{on:true})).json(),{ok:true,say:'done'});assert.deepEqual(s.calls,[['show',{on:true}]]);
  const mine=await (await s.ask('/status',s.token)).json();assert.equal(mine.viewer,'owner');assert.equal(mine.show,true);
});
test('V6. a thousand people watching cost the bot no more than one: the view is made once in 5 seconds',async t=>{
  const s=await site(t),was=s.made();for(let i=0;i<20;i++)await Promise.all(Array.from({length:50},()=>s.ask('/status').then(r=>r.arrayBuffer())));assert.ok(s.made()-was<=3,s.made()-was+' times');
});
test('V7. the graph for visitors holds the paper line only',()=>{
  const g=watchGraph({range:'1d',points:[{t:1,total:2,bot:9,cash:3}],start:1,now:2,trades:[{mint:SEEN}],bot:{points:[1]}});assert.deepEqual(g.points,[{t:1,total:2}]);assert.doesNotMatch(JSON.stringify(g),/bot|cash|NNN/);
});
test('V8. the worker: off until the owner turns it on, and it is saved',()=>{
  const r=readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');assert.match(r,/show:\(\)=>state\.show===true/);assert.match(r,/publicWallet:auth\.hasOwner\?ownerWallet:null/);assert.match(r,/liveWallet:live\?env\.WALLET_ADDRESS/);assert.match(r,/if\(cmd==='show'\)\{state\.show=extra\.on===true;save\(\);/);
});
