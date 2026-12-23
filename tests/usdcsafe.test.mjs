// Real USDC, the order's whole way: every buy that lands is counted once, nothing is sent twice, no order is lost and none blocks the
// desk for good. Stand-ins only: no network, no real key, no real order.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {b58enc} from '../auth.mjs';
import {loadBotKey} from '../botkey.mjs';
import {USDC} from '../usdc.mjs';
import {botBook,swap,settleBot} from '../usdcbot.mjs';
import {botCycle} from '../botrun.mjs';
import {fresh,start,submit,confirm,dropOrder,openView} from '../usdcdesk.mjs';
import {installClock} from '../engine.mjs';
import {book} from '../strategy.mjs';
import {desk} from '../desk.mjs';
import {buildTx} from './txfixture.mjs';

const pair=generateKeyPairSync('ed25519'),pub=pair.publicKey.export({format:'der',type:'spki'}).subarray(-32),ME=b58enc(pub);
const COIN='A'.repeat(40)+'pump',NEXT='C'.repeat(40)+'pump';
const signedTx=(n=7)=>{const t=buildTx(pub,{extra:[Buffer.alloc(32,n)]}),s=sign(null,t.subarray(65),pair.privateKey);s.copy(t,1);return {b64:t.toString('base64'),sig:b58enc(s)};};
const reply=d=>({ok:true,json:async()=>d});
const bal=(mint,ui)=>({owner:ME,mint,uiTokenAmount:{uiAmount:ui}});
// The real node answers `jsonParsed` with accounts as objects, not as plain text.
const landed=(mint=COIN,who=ME)=>({blockTime:1,meta:{err:null,fee:5000,preTokenBalances:[bal(USDC,5)],postTokenBalances:[bal(USDC,4),bal(mint,1000)]},
  transaction:{message:{accountKeys:[{pubkey:who,signer:true,source:'transaction',writable:true},{pubkey:USDC,signer:false,source:'transaction',writable:false}]}}});
// A stand-in chain. `send`: what sendRawTransaction does. `tx`, `seen`, `height`: what the node knows.
const net=(o={})=>{
  const c={sent:[],asked:[],tx:null,seen:null,height:1000,send:sig=>reply({result:sig}),...o};
  c.api=async(url,opt)=>{
    if(url.includes('jup.ag')){const q=new URL(url).searchParams,mint=q.get('outputMint');await c.slow?.(mint);
      return reply({inputMint:USDC,outputMint:mint,taker:ME,inAmount:q.get('amount'),outAmount:'1000000000',slippageBps:100,transaction:'x'.repeat(200),requestId:'r-'+mint[0]});}
    const {method,params}=JSON.parse(opt.body);c.asked.push(method);
    if(method==='sendRawTransaction'){c.sent.push(params[0]);c.onSend?.();return c.send(b58enc(Buffer.from(params[0],'base64').subarray(1,65)));}
    if(method==='getTransaction')return reply({result:c.tx});
    if(method==='getSignatureStatuses')return reply({result:'statuses' in c?c.statuses:{value:[c.seen]}});
    if(method==='getBlockHeight')return reply({result:c.height});
    throw Error('unexpected '+method);
  };
  return c;
};
const lost=()=>{throw Error('timeout');},refused=()=>reply({error:{code:-32002,message:'Blockhash not found'}});
const opened=async(c,mint=COIN)=>{const u=fresh({});assert.ok((await start(u,{owner:ME,mint,usd:1},'k',c.api)).ok);return u;};

test('U1. the receipt is read as the real node writes it: the buy is done and counts toward the day',async()=>{
  const c=net(),u=await opened(c),s=signedTx();
  assert.deepEqual(await submit(u,{requestId:'r-A',signed:s.b64},c.api),{ok:true,signature:s.sig});
  c.tx=landed();const r=await confirm(u,c.api);
  assert.equal(r.state,'done');assert.equal(u.spent,1);assert.equal(u.log.length,1);assert.equal(u.open,null);
});
test('U2. another wallet\'s swap is still no receipt',async()=>{
  const c=net(),u=await opened(c);await submit(u,{requestId:'r-A',signed:signedTx().b64},c.api);
  c.tx=landed(COIN,'D'.repeat(44));assert.equal((await confirm(u,c.api)).state,'failed');assert.equal(u.spent,0);
});
test('U3. two "prepare" at once: the late one is refused and never replaces an order that went out',async()=>{
  let release;const c=net({slow:m=>m===NEXT?new Promise(r=>{release=r;}):null}),u=fresh({});
  const late=start(u,{owner:ME,mint:NEXT,usd:1},'k',c.api);
  await start(u,{owner:ME,mint:COIN,usd:1},'k',c.api);await submit(u,{requestId:'r-A',signed:signedTx().b64},c.api);
  release();const r=await late;assert.equal(r.ok,false);assert.match(r.why,/one USDC order at a time/);assert.equal(u.open.mint,COIN);
  c.tx=landed();assert.equal((await confirm(u,c.api)).state,'done');assert.equal(u.spent,1);
});
test('U4. two "prepare" at once cannot pass the daily limit',async()=>{
  let release;const c=net({slow:m=>m===NEXT?new Promise(r=>{release=r;}):null}),u=fresh({});u.spent=4;
  const late=start(u,{owner:ME,mint:NEXT,usd:1},'k',c.api);
  await start(u,{owner:ME,mint:COIN,usd:1},'k',c.api);await submit(u,{requestId:'r-A',signed:signedTx().b64},c.api);
  c.tx=landed();await confirm(u,c.api);assert.equal(u.spent,5);
  release();const r=await late;assert.equal(r.ok,false);assert.match(r.why,/daily limit/);assert.equal(u.open,null);
});
test('U5. the order is on disk, with its signature, before it is sent: a hard stop during the send forgets nothing',async()=>{
  const c=net(),u=await opened(c),s=signedTx();let disk=JSON.stringify(u),atSend;c.onSend=()=>{atSend=disk;};c.send=lost;
  await submit(u,{requestId:'r-A',signed:s.b64},c.api,()=>{disk=JSON.stringify(u);});
  const again=fresh(JSON.parse(atSend)); // the worker was killed at the send and starts again from its disk
  assert.equal(dropOrder(again).ok,false);assert.equal((await submit(again,{requestId:'r-A',signed:s.b64},c.api)).ok,false);assert.equal(c.sent.length,1);
  c.tx=landed();assert.equal((await confirm(again,c.api)).state,'done');assert.equal(again.spent,1);assert.equal(again.log[0].signature,s.sig);
});
test('U6. when the order cannot be saved it is not sent',async()=>{
  const c=net(),u=await opened(c),s=signedTx();
  const r=await submit(u,{requestId:'r-A',signed:s.b64},c.api,()=>{throw Error('disk full');});
  assert.equal(r.ok,false);assert.equal(c.sent.length,0);assert.equal(openView(u.open).sent,false);
  assert.ok((await submit(u,{requestId:'r-A',signed:s.b64},c.api)).ok,'and may be sent later');
});
test('U7. the answer to the send was lost but the swap landed: it is counted, once',async()=>{
  const c=net({send:lost}),u=await opened(c),s=signedTx();
  const r=await submit(u,{requestId:'r-A',signed:s.b64},c.api);assert.equal(r.ok,false);assert.match(r.why,/chain/);
  assert.equal(openView(u.open).sent,true);assert.equal((await confirm(u,c.api)).state,'pending');
  c.tx=landed();const both=await Promise.all([confirm(u,c.api),confirm(u,c.api)]);
  assert.deepEqual(both.map(x=>x.state),['done','done']);assert.equal(u.spent,1);assert.equal(u.log.length,1);
});
test('U8. a refused send closes by itself once the chain proves it can never land; until then nothing else may start',async()=>{
  for(const send of [refused,lost]){
    const c=net({send}),u=await opened(c);await submit(u,{requestId:'r-A',signed:signedTx().b64},c.api);
    for(const height of [1000,1200,1500]){c.height=height;assert.equal((await confirm(u,c.api)).state,'pending',String(height));assert.equal(dropOrder(u).ok,false);assert.equal((await start(u,{owner:ME,mint:NEXT,usd:1},'k',c.api)).ok,false);}
    c.height=1700;const r=await confirm(fresh(JSON.parse(JSON.stringify(u))),c.api);assert.equal(r.state,'failed','after a restart too');
    assert.equal((await confirm(u,c.api)).state,'failed');assert.equal(u.open,null);assert.equal(u.spent,0);
    assert.ok((await start(u,{owner:ME,mint:NEXT,usd:1},'k',c.api)).ok);assert.equal(c.sent.length,1);
  }
});
test('U9. no proof, no closing: the node has seen it, or its answer cannot be read',async()=>{
  for(const odd of [{seen:{slot:1,err:null}},{statuses:null},{statuses:{}},{height:null},{height:'9999'}]){
    const c=net({send:lost}),u=await opened(c);await submit(u,{requestId:'r-A',signed:signedTx().b64},c.api);
    await confirm(u,c.api);Object.assign(c,{height:9999},odd);
    for(let i=0;i<3;i++)assert.equal((await confirm(u,c.api)).state,'pending',JSON.stringify(odd));assert.equal(u.open.mint,COIN);
  }
});
test('U10. a swap your wallet did not sign is not sent, and the order can still be dropped',async()=>{
  const c=net(),u=await opened(c);
  const r=await submit(u,{requestId:'r-A',signed:buildTx(pub).toString('base64')},c.api);
  assert.equal(r.ok,false);assert.match(r.why,/not signed/);assert.equal(c.sent.length,0);assert.deepEqual(dropOrder(u),{ok:true});
});
test('U11. an order left locked by the older version can be dropped after a while; its amount still counts, as its result is unknown',async()=>{
  const now=Date.UTC(2026,11,21,12),clock=installClock(now);
  try{
    const u=fresh({open:{owner:ME,mint:COIN,usd:1,requestId:'r',at:now,tried:true}});
    assert.equal(openView(u.open).canDrop,false);assert.equal(dropOrder(u).ok,false);
    clock.set(now+6*60000);assert.equal(openView(u.open).canDrop,true);
    const r=dropOrder(u);assert.equal(r.ok,true);assert.match(r.why,/still counts/);assert.equal(u.open,null);assert.equal(u.spent,1);
  }finally{clock.restore();}
});
test('U12. what the page is told about an order',()=>{
  const o={owner:ME,mint:COIN,usd:1,requestId:'r',at:Date.now()};
  assert.equal(openView(null),null);
  assert.deepEqual(openView(o),{mint:COIN,usd:1,at:o.at,signature:null,sent:false,asks:false,canDrop:true});
  assert.deepEqual(openView({...o,tried:true,known:'S'}),{mint:COIN,usd:1,at:o.at,signature:null,sent:true,asks:true,canDrop:false});
  assert.deepEqual(openView({...o,tried:true,signature:'S'}),{mint:COIN,usd:1,at:o.at,signature:'S',sent:true,asks:true,canDrop:false});
});
test('U16. the desk itself saves the sent order before the network hears of it',async t=>{
  const c=net(),u=fresh({}),s=signedTx();let disk='',atSend='';c.onSend=()=>{atSend=disk;};
  const {server,url}=await desk(0,()=>({cash:55}),()=>{},{usdc:{owner:ME,jupiterKey:'k',state:()=>u,save(){disk=JSON.stringify(u);},view:()=>null,api:c.api}});t.after(()=>server.close());
  const o=new URL(url),post=async(p,b)=>(await fetch(o.origin+p,{method:'POST',headers:{Authorization:'Bearer '+o.hash.slice(1),Origin:o.origin},body:JSON.stringify(b)})).json();
  assert.ok((await post('/usdc/start',{mint:COIN,usd:1})).ok);assert.ok((await post('/usdc/submit',{requestId:'r-A',signed:s.b64})).ok);
  assert.deepEqual([JSON.parse(atSend).open.tried,JSON.parse(atSend).open.known],[true,s.sig]);
});
test('U17. two late looks at a dead order leave the next order alone',async()=>{
  const c=net({send:lost}),u=await opened(c);await submit(u,{requestId:'r-A',signed:signedTx().b64},c.api);await confirm(u,c.api);c.height=9999;
  let go;const wait=new Promise(r=>{go=r;}),slow=async(url,opt)=>{const x=await c.api(url,opt);if(JSON.parse(opt.body).method==='getBlockHeight')await wait;return x;};
  const late=confirm(u,slow);assert.equal((await confirm(u,c.api)).state,'failed');
  await start(u,{owner:ME,mint:NEXT,usd:1},'k',c.api);const next=u.open;go();assert.equal((await late).state,'failed');
  assert.equal(next.mint,NEXT);assert.equal(u.open,next);
});
test('U18. a transaction the node returns without its details is no answer yet: the order stays open',async()=>{
  for(const odd of [{meta:null},{meta:{err:null,preTokenBalances:null,postTokenBalances:null}},{}]){
    const c=net(),u=await opened(c);await submit(u,{requestId:'r-A',signed:signedTx().b64},c.api);
    c.tx={...landed(),...odd};if(!('meta' in odd))delete c.tx.meta;
    assert.equal((await confirm(u,c.api)).state,'pending');assert.ok(u.open);
    c.tx=landed();assert.equal((await confirm(u,c.api)).state,'done');assert.equal(u.spent,1);
  }
  const c=net(),u=await opened(c);await submit(u,{requestId:'r-A',signed:signedTx().b64},c.api);
  c.tx={...landed(),meta:{err:{InstructionError:1},fee:5000}};assert.equal((await confirm(u,c.api)).state,'failed','a failed swap is a clear answer');
});
test('U19. how an order ended is kept, so every open page can tell it',async()=>{
  const end=async(how)=>{const c=net({send:how==='gone'?lost:sig=>reply({result:sig})}),u=await opened(c),at=u.open.at;
    if(how==='drop')dropOrder(u);
    else{await submit(u,{requestId:'r-A',signed:signedTx().b64},c.api);if(how==='done')c.tx=landed();else{await confirm(u,c.api);c.height=9999;}await confirm(u,c.api);}
    assert.equal(u.open,null);assert.equal(u.last.at,at);return u.last;};
  const done=await end('done');assert.equal(done.state,'done');assert.equal(done.receipt.usdc,1);
  const gone=await end('gone');assert.equal(gone.state,'failed');assert.match(gone.why,/never reached/);
  assert.match((await end('drop')).why,/dropped/);
  const u=fresh({open:{owner:ME,mint:COIN,usd:1,requestId:'r',at:Date.now()-6*60000}});assert.match(u.last.why,/not signed within 5 minutes/);
});
test('U20. bytes that are no transaction: the answer promises no look at the chain',async()=>{
  const c=net({send:refused}),u=await opened(c),r=await submit(u,{requestId:'r-A',signed:'a'.repeat(300)},c.api);
  assert.equal(r.ok,false);assert.doesNotMatch(r.why,/closes by itself|asks the chain/);assert.match(r.why,/can be dropped/);
  assert.equal(openView(u.open).asks,false);
});
test('U21. the real worker tells its page about a lost send, and starts the day and forgets an unsigned order without a click',async t=>{
  const yesterday=new Date(Date.now()-864e5).toISOString().slice(0,10),ask=async open=>{
    const dir=fs.mkdtempSync(join(tmpdir(),'ghost-usdc-')),pre=join(dir,'pre.mjs');
    fs.writeFileSync(join(dir,'state.json'),JSON.stringify({paper:book(55),live:book(0),ai:{spent:0,pending:null,log:[]},usdc:{day:yesterday,spent:5,open,log:[]}}));
    // The day and the order grow old while the worker runs: the clock jumps after the start.
    fs.writeFileSync(pre,"globalThis.fetch=async()=>{throw Error('no network in this test');};globalThis.WebSocket=undefined;const real=Date.now;Date.now=()=>real()-864e5+(globalThis.late??0);process.on('SIGUSR2',()=>{globalThis.late=864e5;});");
    const p=spawn(process.execPath,['--import',pre,'runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),env:{PATH:process.env.PATH,GHOST_DATA_DIR:dir,GHOST_FEED:'off',GHOST_RECORD:'off',TRADING_MODE:'paper',OWNER_WALLET:ME,PORT:'0'}});
    t.after(()=>{p.kill();fs.rmSync(dir,{recursive:true,force:true});});
    for(let i=0;i<100&&!fs.existsSync(join(dir,'desk.url'));i++)await new Promise(r=>setTimeout(r,100));
    const u=new URL(fs.readFileSync(join(dir,'desk.url'),'utf8')),status=async()=>(await (await fetch(u.origin+'/status',{method:'POST',headers:{Authorization:'Bearer '+u.hash.slice(1),Origin:u.origin}})).json()).usdc;
    const before=await status();p.kill('SIGUSR2');await new Promise(r=>setTimeout(r,200));return [before,await status()];
  };
  const order={owner:ME,mint:COIN,usd:1,requestId:'r',at:Date.now()-864e5};
  const [[a,b],[c]]=await Promise.all([ask(order),ask({...order,tried:true,known:'K'.repeat(80)})]);
  assert.equal(a.spent,5);assert.equal(a.open.sent,false);assert.equal(b.spent,0);assert.equal(b.open,null);assert.match(b.last.why,/not signed/);
  assert.deepEqual([c.open.sent,c.open.asks,c.open.canDrop],[true,true,false]);assert.ok(!('known' in c.open));
});

// The bot. Something happens while Jupiter prepares the order: `during` runs before Jupiter answers.
const key=loadBotKey(b58enc(Buffer.concat([pair.privateKey.export({format:'der',type:'pkcs8'}).subarray(-32),pub])));
const jupiter=(during,sent)=>async(url,opt)=>{
  if(url.includes('/execute')){sent.push(opt.body);return reply({status:'Success'});}
  if(!url.includes('/order?')){const m=JSON.parse(opt.body).method;return reply({result:{value:m==='getBalance'?1e9:[{account:{data:{parsed:{info:{tokenAmount:{uiAmount:50}}}}}}]}});}
  during();const q=new URL(url).searchParams;
  return reply({inputMint:q.get('inputMint'),outputMint:q.get('outputMint'),taker:q.get('taker'),inAmount:q.get('amount'),outAmount:'250000000',slippageBps:100,
    transaction:buildTx(pub,{extra:[Buffer.alloc(32,7)]}).toString('base64'),requestId:'r',lastValidBlockHeight:'1000',router:'metis'});
};
const holding=b=>{b.pos={mint:COIN,qty:1000,raw:'1000000000',cost:1,price:0.001,time:Date.now()};return b;};
test('U13. the kill switch pressed while Jupiter prepares a buy stops that buy',async()=>{
  const b=botBook(),sent=[];
  const r=await swap(b,{side:'buy',mint:COIN,usd:1,reason:'x'},{key,jupKey:'k',save(){},api:jupiter(()=>{b.kill=true;},sent)});
  assert.equal(r.ok,false);assert.match(r.why,/kill switch/);assert.equal(sent.length,0);assert.equal(b.pending,null);assert.equal(b.spent,0);
});
test('U14. Stop pressed at that moment stops the buy too, through the whole bot cycle',async()=>{
  const b=botBook(),sent=[];let on=true;const row={mint:COIN,cap:10000,price:0.004,native:0.00004,at:Date.now(),priceAt:Date.now(),buys:30,sells:5,change:20,volume:5000};
  b.seen={[COIN]:{price:0.0039,at:Date.now()-5000}};
  const r=await botCycle({b,key,jupKey:'k',rows:[row],approve:async()=>true,refresh:async()=>row,running:()=>on,save(){},api:jupiter(()=>{on=false;},sent)});
  assert.equal(sent.length,0);assert.match(r.text,/stopped/i);assert.equal(b.pending,null);assert.equal(b.spent,0);
});
test('U15. a sale is not held back by either: the bot can always get out of a coin',async()=>{
  const b=holding(botBook()),sent=[];let on=true;
  const r=await swap(b,{side:'sell',mint:COIN,reason:'stop'},{key,jupKey:'k',save(){},running:()=>on,api:jupiter(()=>{b.kill=true;on=false;},sent)});
  assert.equal(r.ok,true);assert.equal(sent.length,1);
});
// Jupiter's answer has no lastValidBlockHeight, and the order never lands.
const noExpiry=async side=>{
  const b=side==='sell'?holding(botBook()):botBook(),api=jupiter(()=>{},[]),strip=async(u,o)=>{const r=await api(u,o),d=await r.json();delete d.lastValidBlockHeight;return reply(d);};
  assert.ok((await swap(b,{side,mint:COIN,usd:side==='buy'?1:undefined,reason:'x'},{key,jupKey:'k',save(){},api:strip})).ok);assert.equal(b.pending.lastValid,null);return b;
};
test('U22. a bot order without an end block does not block the bot for good: once it can never land it closes, and the coin can be sold',async()=>{
  for(const side of ['sell','buy']){
    const b=await noExpiry(side),c=net();
    for(const height of [1000,1200,1500]){c.height=height;assert.equal(await settleBot(b,key.address,c.api),'waiting',side+' '+height);assert.ok(b.pending);}
    const again=JSON.parse(JSON.stringify(b));c.height=1700; // the same after a restart
    for(const x of [b,again]){assert.equal(await settleBot(x,key.address,c.api),'not landed');assert.equal(x.pending,null);assert.equal(x.spent,0);assert.equal(x.failed.length,1);}
    const sent=[],next=side==='sell'?{side:'sell',mint:COIN,reason:'stop'}:{side:'buy',mint:COIN,usd:1,reason:'x'};
    assert.ok((await swap(b,next,{key,jupKey:'k',save(){},api:jupiter(()=>{},sent)})).ok);assert.equal(sent.length,1);
  }
});
test('U23. without an end block nothing unclear closes the order, and a late landing still counts',async()=>{
  for(const odd of [{seen:{slot:1,err:null}},{statuses:null},{statuses:{}},{height:null},{height:'99999'}]){
    const b=await noExpiry('sell'),c=net();await settleBot(b,key.address,c.api);Object.assign(c,{height:99999},odd);
    for(let i=0;i<3;i++)assert.equal(await settleBot(b,key.address,c.api),'waiting',JSON.stringify(odd));assert.ok(b.pending);assert.ok(b.pos);
  }
  const b=await noExpiry('buy'),c=net();await settleBot(b,key.address,c.api);
  const amt=(mint,ui)=>({...bal(mint,ui),owner:key.address,uiTokenAmount:{uiAmount:ui,amount:String(ui*1e6)}});
  c.height=99999;c.tx={transaction:{message:{accountKeys:[key.address]}},meta:{err:null,fee:5000,preTokenBalances:[amt(USDC,5)],postTokenBalances:[amt(USDC,4),amt(COIN,1000)]}};
  assert.equal(await settleBot(b,key.address,c.api),'filled');assert.equal(b.pos.mint,COIN);assert.equal(b.spent,1);
});
