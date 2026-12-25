// The second full scan: every problem it proved, one test each. No network, no real money, made-up keys only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import net from 'node:net';
import {generateKeyPairSync,sign} from 'node:crypto';
import {b58enc} from '../auth.mjs';
import * as S from '../strategy.mjs';
import {createFeed,FEED} from '../feed.mjs';
import {paperMoney} from '../portfolio.mjs';
import {createRecorder,readEvents} from '../record.mjs';
import {receipt,prepare,USDC} from '../usdc.mjs';
import {checkMessage} from '../txcheck.mjs';
import {nextMode} from '../mode.mjs';
import {deskPage} from '../deskpage.mjs';
import {buildTx,prog} from './txfixture.mjs';

const B58='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789',coin=i=>(B58[i%57]+B58[Math.floor(i/57)%57]).repeat(22),dev='W'.repeat(44),curve='D'.repeat(44),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let k=0;
// Trades that link up on the coin's own curve, as real ones do. left = tokens on the curve before the first trade.
const trade=(f,mint,{n=16,age=3000,left=1e9,wallet=coin(20),price=1e-7,sol=.5,now=Date.now()}={})=>{for(let i=0;i<n;i++){left-=sol/price;f.ingest({sig:'t'+(++k),mint,wallet,side:'buy',sol,tokens:sol/price,price,time:now-age+i*10,reserve:left});}return left;};
const dexCoin=i=>({mint:coin(i),cap:9000,price:9e-6,native:9e-8,at:Date.now(),fetchedAt:Date.now(),dex:'pumpfun',liq:9000,buys:22,sells:5,change:5,volume:800});

test('N1. twelve quiet DEX Screener coins do not take the watch slots kept for new launches',()=>{
  const f=createFeed();f.addDex(Array.from({length:12},(_,i)=>dexCoin(i+1)));
  for(let i=0;i<5;i++)f.addToken({mint:coin(100+i),curve,creator:dev,reserve:1e9,sig:'b'+i});
  const s=f.subs();assert.equal(s.length,FEED.maxSubs);assert.equal(s.filter(m=>[0,1,2,3,4].some(i=>m===coin(100+i))).length,3,'a quarter of the slots');
});
test('N2. a new launch that starts to trade keeps its slot beside twelve trading coins that can never pass the safety check',()=>{for(let late=0;late<=12;late++){ // `late` of the twelve traded 5 ms before the others: which of them get a slot must not matter
  const f=createFeed(),mine=coin(200);f.setSolUsd(100);
  f.addToken({mint:mine,curve,creator:dev,reserve:1e9,sig:'born'});trade(f,mine,{n:1,age:30000,sol:.01});
  f.addDex(Array.from({length:12},(_,i)=>dexCoin(i+1)));for(let i=1;i<=12;i++)trade(f,coin(i),{age:i<=late?2005:2000}); // newer trades, in the zone, creator unknown
  for(let i=0;i<5;i++)f.addToken({mint:coin(100+i),curve,creator:dev,reserve:1e9,sig:'c'+i});
  assert.equal(f.safetyOf(mine).creatorSold,false,'this one can be bought');assert.equal(f.safetyOf(coin(1)).creatorSold,null,'these cannot');
  const s=f.subs();assert.ok(s.includes(mine));assert.equal(s.length,12);assert.equal(Array.from({length:12},(_,i)=>coin(i+1)).filter(m=>s.includes(m)).length,8,'the others get what is left: all but this one and the three discovery slots');
  f.ingest({sig:'sold',mint:mine,wallet:dev,side:'sell',sol:.01,tokens:1e5,price:1e-7,time:Date.now(),reserve:1e9});assert.ok(!f.subs().includes(mine),'its creator sold: no longer first');
}});
test('N3. a coin the AI was asked about rests, also after five times yes when it was not bought; a bought one and a failed call do not',async()=>{
  const ai={log:[]},resting=new Map(),answer=(mint,pass)=>async q=>{ai.log.push({mint,role:'risk',pass});return pass;};
  let g=S.restGate(answer('A',true),ai,resting);assert.equal(await g.approve({mint:'A'}),true);g.done(null);assert.ok(resting.get('A')>Date.now()+170000);
  resting.clear();g=S.restGate(answer('A',true),ai,resting);await g.approve({mint:'A'});g.done('A');assert.equal(resting.size,0,'bought');
  g=S.restGate(answer('B',false),ai,resting);assert.equal(await g.approve({mint:'B'}),false);assert.ok(resting.has('B'));
  resting.clear();g=S.restGate(async()=>false,ai,resting);await g.approve({mint:'C'});g.done(null);assert.equal(resting.size,0,'never asked');
  let asked=0;resting.set('D',Date.now()+1e5);g=S.restGate(async()=>{asked++;return true;},ai,resting);assert.equal(await g.approve({mint:'D'}),false,'a resting coin is not paid for again');assert.equal(asked,0);
  assert.match(readFileSync(new URL('../runner.mjs',import.meta.url),'utf8'),/restGate\(aiGate,state\.ai,resting,live\?null:yes\)/,'the worker uses it');
});
test('N4. a badly typed PAPER_USD never takes money out of the paper account',()=>{
  for(const v of [NaN,0,-5,20,Infinity]){const s={paper:S.book(55),ai:{log:[]},history:[{t:1,cash:55,pos:0,total:55}]};assert.equal(paperMoney(s,v),false,String(v));assert.equal(s.paper.cash,55);assert.equal(s.history[0].cash,55);}
});
test('N5. a full record folder after midnight: the finished day is packed beside the other work, and nothing of it is lost',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'gd-n5-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const line=i=>JSON.stringify({t:i,type:'sol',data:'x'.repeat(200)+i})+'\n';let big='';for(let i=0;i<60000;i++)big+=line(i);writeFileSync(join(dir,'2026-12-23.jsonl'),big);
  const r=createRecorder({dir,now:()=>Date.parse('2026-12-24T00:00:05Z'),capBytes:big.length+100});for(let i=0;i<5;i++)r.record('sol','y'.repeat(100));
  assert.ok(readdirSync(dir).includes('2026-12-23.jsonl'),'not packed inside record()');await r.tidy();
  assert.deepEqual(readdirSync(dir).sort(),['2026-12-23.jsonl.gz','2026-12-24.jsonl']);assert.equal(readEvents(dir).length,60005);
});
test('N6. a followed wallet that bought in the last 5 minutes counts, also when 400 newer trades came after it; an older buy does not',()=>{
  const f=createFeed(),m=coin(1),whale=coin(77),now=Date.now();f.setSolUsd(100);f.addToken({mint:m,curve,creator:dev});
  const at=(wallet,time)=>f.ingest({sig:'n'+(++k),mint:m,wallet,side:'buy',sol:.1,tokens:1e6,price:1e-7,time});at(coin(78),now-310000);at(whale,now-60000);
  for(let i=0;i<400;i++)at(coin(100+i),now-50000+i*10);const b=f.coins().find(c=>c.mint===m).buyers;assert.ok(b.includes(whale));assert.ok(!b.includes(coin(78)));assert.equal(new Set(b).size,b.length);
});

// ---- the real worker, with a made-up network
const pair=generateKeyPairSync('ed25519'),me=b58enc(pair.publicKey.export({format:'der',type:'spki'}).subarray(-32)),LINK='test-admin-key-0123456789abcdef'; // made up
const QUIET='let n=0;globalThis.fetch=async u=>{if(String(u).includes("token-profiles"))n++;if(n===4)throw Error("down");return {ok:true,json:async()=>[]};}';
async function worker(t,{state={},env={},preload=QUIET}={}){
  const dir=mkdtempSync(join(tmpdir(),'gd-n-'));writeFileSync(join(dir,'state.json'),JSON.stringify({paper:S.book(100),live:S.book(0),ai:{spent:0,pending:null,log:[]},...state}));
  const child=spawn(process.execPath,['--import',preload.startsWith('./')?preload:'data:text/javascript,'+preload,'runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_LOCK_FILE:join(dir,'l.lock'),
    GHOST_DATA_DIR:dir,PORT:'0',GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_ADMIN_KEY:LINK,OWNER_WALLET:me,WALLET_ADDRESS:me,...env}});
  let out='';for(const s of [child.stdout,child.stderr])s.on('data',d=>{out+=d;});t.after(()=>{child.kill('SIGKILL');rmSync(dir,{recursive:true,force:true});});
  const until=async(what,ms=9000)=>{for(const end=Date.now()+ms;Date.now()<end;await sleep(30))if(await what())return;throw Error('it never came: '+what+'\n'+out);};
  await until(()=>/Hosted desk on port \d+/.test(out));const port=Number(/Hosted desk on port (\d+)/.exec(out)[1]),base='http://127.0.0.1:'+port;
  const c=await (await fetch(base+'/auth/challenge',{method:'POST'})).json(),{token}=await (await fetch(base+'/auth/login',{method:'POST',body:JSON.stringify({address:me,nonce:c.nonce,signature:b58enc(sign(null,Buffer.from(c.message),pair.privateKey))})})).json();
  const post=(p,body)=>fetch(base+p,{method:'POST',headers:{authorization:'Bearer '+token,origin:'https://127.0.0.1:'+port,'x-risk-ack':'accepted'},body:body&&JSON.stringify(body)}).then(r=>r.json());
  return {child,port,base,out:()=>out,until,post,status:()=>post('/status')};
}
test('N7. after a button or a short outage the status box goes back to what the scan says, also when that did not change',async t=>{
  const w=await worker(t,{env:{GHOST_AUTOSTART:'on',SCAN_MS:'2000'}}),back=()=>w.until(async()=>/Live prices are not coming in/.test((await w.status()).plain),12000);await back();
  await w.post('/kill');assert.match((await w.status()).plain,/KILL SWITCH/);await back();
  await w.post('/unkill');assert.doesNotMatch((await w.status()).plain,/not coming in/);await back();
});
test('N8. the stop signal ends the worker within seconds, also with an open connection that never asks anything',async t=>{
  const w=await worker(t),quiet=net.connect(w.port,'127.0.0.1');quiet.on('error',()=>{});t.after(()=>quiet.destroy());await new Promise(r=>quiet.on('connect',r));await sleep(100);
  const ended=new Promise(r=>w.child.on('exit',()=>r(true)));w.child.kill('SIGTERM');assert.equal(await Promise.race([ended,sleep(5500).then(()=>false)]),true);
});
test('N9. the page opens with anything after a "?" in its address',async t=>{
  const w=await worker(t);for(const p of ['/','/?utm_source=x','/?fbclid=1&a=2']){const r=await fetch(w.base+p);assert.equal(r.status,200,p);assert.match(await r.text(),/<title>/);}
  assert.equal((await fetch(w.base+'/other?x')).status,405);
});
test('N10. the shared private link never shows whom the owner follows, also not on a coin those wallets bought',async t=>{
  const {desk,report}=await import('../desk.mjs'),d=await desk(0,()=>({...report(S.book(55),[]),zone:[{mint:coin(1),followed:['Alice'],buyers:[coin(2)]}],smart:{on:true,list:[{name:'Alice',address:coin(2)}],max:20}}),()=>{},{hosted:true,adminKey:LINK,portfolio:()=>({points:[]})});
  t.after(()=>d.server.close());const s=await (await fetch(new URL(d.url).origin+'/status',{method:'POST',headers:{authorization:'Bearer '+LINK}})).json();
  assert.equal(s.zone.length,1);assert.deepEqual(s.zone[0].followed,[]);assert.ok(!JSON.stringify(s).includes('Alice'));
});

// ---- real money: made-up answers only
test('M1. the receipt keeps nine decimals, so a small amount of an expensive coin is not rounded away',()=>{
  const bal=(mint,ui)=>({owner:me,mint,uiTokenAmount:{uiAmount:ui}}),of=q=>receipt({meta:{err:null,fee:5000,preTokenBalances:[bal(USDC,10)],postTokenBalances:[bal(USDC,9),bal(coin(1),q)]},transaction:{message:{accountKeys:[me]}}},{owner:me,mint:coin(1)}).qty;
  assert.equal(of(.00001053),.00001053);assert.equal(of(4.2e-7),4.2e-7);assert.equal(of(2500),2500);
});
test('M2. the USDC card never asks for a route that needs a second signature',async()=>{
  let url='';await prepare({owner:me,mint:coin(1),usd:1},'k',async u=>{if(String(u).includes('jup.ag'))url=String(u);throw Error('down');});assert.equal(new URL(url).searchParams.get('excludeRouters'),'jupiterz,dflow,okx');
});
test('M3. a swap with a huge network fee is not signed; a normal one is',()=>{
  const pub=pair.publicKey.export({format:'der',type:'spki'}).subarray(-32),u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;};
  const budget=(...ixs)=>{const tx=buildTx(pub,{ixs:[...ixs.map(data=>({prog:prog('budget'),accts:[],data})),{prog:prog('jupiter'),accts:[0],data:Buffer.from([1])}]});return checkMessage(tx.subarray(65),me);},units=n=>Buffer.concat([Buffer.from([2]),u32(n)]),price=n=>Buffer.concat([Buffer.from([3]),u64(n)]);
  assert.equal(budget(units(1400000),price(1000000)),'','0.0014 SOL');assert.match(budget(units(1400000),price(1e9)),/network fee/,'1.4 SOL');assert.match(budget(price(1e9)),/network fee/,'no limit given: the highest one counts');
  assert.match(budget(price(1e9),units(1400000)),/network fee/,'in any order');assert.equal(budget(units(200000),price(20000000)),'','0.004 SOL in a busy hour');assert.match(budget(Buffer.from([3,1])),/unreadable|network fee/);
});
test('M4. the desk stays on paper when the real book belongs to another wallet than WALLET_ADDRESS',()=>{
  const all={live:false,armedOk:true,gate:{ok:true},hosted:true,ack:true,owner:true,open:false};assert.equal(nextMode(all).live,true);
  const r=nextMode({...all,otherWallet:true});assert.equal(r.live,false);assert.match(r.say,/WALLET_ADDRESS/);assert.equal(nextMode({...all,live:true,open:true,otherWallet:true}).live,true,'an open position is never hidden');
});
const wins=()=>{let at=Date.now()-1e8;const log=[];for(let i=0;i<200;i++)log.push({time:at++,mode:'paper',side:'buy',mint:coin(1),qty:100,price:.05,fee:.1},{time:at++,mode:'paper',side:'sell',mint:coin(1),qty:100,price:.07,fee:.1});return log;};
const ARMED={TRADING_MODE:'live',PUMPPORTAL_API_KEY:'k',SOLANA_RPC_URL:'http://127.0.0.1:9',GHOST_AI:'on',OPENROUTER_API_KEY:'sk-or-made-up-key-0123456789'};
test('M5. real mode: a failed AI call is asked again by itself after its rest, and the box never says "rules-only" or "ai clear"',async t=>{
  // The made-up market of realfixes.net.mjs, a clock 20 times faster, and an OpenRouter that is always busy.
  const preload='const t0=Date.now(),real=Date.now.bind(Date);Date.now=()=>t0+(real()-t0)*20;await import("'+new URL('./realfixes.net.mjs',import.meta.url)+'");const net=globalThis.fetch;globalThis.fetch=async(u,o)=>{if(!String(u).includes("openrouter"))return net(u,o);console.log(">>> AI");return {ok:false,status:429,json:async()=>({})};}';
  const w=await worker(t,{state:{paper:{...S.book(100),log:wins()}},env:ARMED,preload});await w.post('/mode');const s=await w.status();assert.equal(s.mode,'live',s.message);
  await w.post('/start');await w.until(()=>w.out().split('>>> AI').length>3,25000);
  assert.doesNotMatch(w.out()+(await w.status()).plain,/Rules-only|ai clear|>>> ORDER/);
});
test('M6. a restart with a real coin held and the AI money used up: the AI is on for the next day',async t=>{
  const w=await worker(t,{state:{live:{...S.book(0),owner:me,pos:{mint:coin(1),qty:1000,cost:.005,price:.00001,time:Date.now()}},ai:{spent:.5,total:.5,day:S.day(),limit:.5,pending:null,log:[]}},env:ARMED}),s=await w.status();
  assert.equal(s.mode,'live');assert.equal(s.aiOn,true);assert.match(s.aiWhy,/Daily AI limit/);assert.doesNotMatch(w.out(),/Rules only/);
});

// ---- the page
test('N11. words on the page: the footer names the real USDC card, an empty time range says so, the paper bot does not speak in the real bot\'s card, a lost key is no longer "accepted"',()=>{
  assert.doesNotMatch(deskPage,/No wallet, no real orders/);assert.equal(deskPage.split('The USDC buy card is real money, signed in your own wallet.').length-1,2);
  assert.match(deskPage,/No points in this time\./);assert.match(deskPage,/if\(on\)\$\('botmsg'\)\.textContent=s\.message/);assert.match(deskPage,/from!=='desk'&&\$\('who'\)\.textContent\.startsWith\('AI key accepted'\)/);
});
test('N12. two trades that arrive in the wrong order do not cost a coin its watch slot; a hole that stays does',t=>{
  const real=Date.now;let shift=0;Date.now=()=>real()+shift;t.after(()=>{Date.now=real;});
  const f=createFeed(),mine=coin(200);f.setSolUsd(100);f.addToken({mint:mine,curve,creator:dev,reserve:1e9,sig:'born'});let left=trade(f,mine,{n:3,age:9000});
  for(let i=1;i<=12;i++){f.addToken({mint:coin(i),curve,creator:dev,reserve:1e9,sig:'h'+i});trade(f,coin(i),{age:2000});} // twelve more good coins with newer trades
  const at=(id,l,time)=>f.ingest({sig:id,mint:mine,wallet:coin(20),side:'buy',sol:.5,tokens:5e6,price:1e-7,time,reserve:l});
  for(let i=0;i<4;i++)at('late'+i,left-=5e6,Date.now()-900+i);assert.ok(f.subs().includes(mine),'the newest trades of all');
  at('second',left-1e7,Date.now());assert.equal(f.safetyOf(mine).creatorSold,null,'one trade is missing right now');assert.ok(f.subs().includes(mine),'it keeps its slot while the other one is on its way');
  at('first',left-5e6,Date.now());assert.equal(f.safetyOf(mine).creatorSold,false,'and the chain is whole again');
  at('far',left-3e7,Date.now());shift=6000;assert.ok(!f.subs().includes(mine),'a hole of more than 5 seconds: the slot goes to a coin that can be bought');
});
test('M7. real mode: a coin that rests after the AI does not hold up the others, the held coin always stays in, and a yes whose scan then fails rests too',async()=>{
  const rows=['A','B','C'].map(mint=>({mint})),resting=new Map([['A',Date.now()+1e5],['B',Date.now()-1]]);
  assert.deepEqual(S.awake(rows,resting,null).map(r=>r.mint),['B','C']);assert.deepEqual(S.awake(rows,resting,'A').map(r=>r.mint),['A','B','C']);
  const src=readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');assert.match(src,/await step\(b,awake\(rows,resting,b\.pos\?\.mint\),/);assert.match(src,/finally \{asked\?\.done\(/);
});
test('N13. a new desk without any history is not told to look for a line that does not exist',()=>{assert.match(deskPage,/No points in this time\. If the desk ran before, tap all to see the whole line\./);});
