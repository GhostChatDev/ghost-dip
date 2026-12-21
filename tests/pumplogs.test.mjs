// Feed fix: read each trade from the logsNotification (Pump TradeEvent), never from getTransaction. Fake data, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTradeEvent,parseLogs,b58encode,b58decode,PUMP_ID,TRADE_DISC} from '../pumplogs.mjs';
import {startFeed} from '../net.mjs';
import {createFeed,entryOpts} from '../feed.mjs';
import {feedLine} from '../desk.mjs';
import {installClock} from '../engine.mjs';

const WSOL='So11111111111111111111111111111111111111112';
const keyOf=n=>{const b=Buffer.alloc(32,n);b[0]=n;return b58encode(b);};
const MINT=keyOf(7),USER=keyOf(9),OTHER='Ra11111111111111111111111111111111111111111'.slice(0,43);
// Build a TradeEvent the way the Pump IDL lays it out: 8 byte discriminator, mint, sol u64, tokens u64, is_buy, user, timestamp i64, reserves.
function event({mint=MINT,sol=1.5,tokens=2e6,buy=true,user=USER,ts=Math.floor(Date.now()/1000),disc=TRADE_DISC}={}){
  const b=Buffer.alloc(113);
  Buffer.from(disc,'hex').copy(b,0);
  b58decode(mint).copy(b,8);
  b.writeBigUInt64LE(BigInt(Math.round(sol*1e9)),40);
  b.writeBigUInt64LE(BigInt(Math.round(tokens*1e6)),48);
  b[56]=buy?1:0;
  b58decode(user).copy(b,57);
  b.writeBigInt64LE(BigInt(ts),89);
  b.writeBigUInt64LE(30000000000n,97);b.writeBigUInt64LE(1073000000000000n,105);
  return b.toString('base64');
}
const pumpLogs=(...data)=>[`Program ${PUMP_ID} invoke [1]`,'Program log: Instruction: Buy',...data.map(d=>'Program data: '+d),`Program ${PUMP_ID} success`];

test('L1. base58 round-trips and matches the known wrapped-SOL key; the discriminator is the one in the official Pump IDL',()=>{
  assert.equal(b58decode(WSOL).toString('hex'),'069b8857feab8184fb687f634618c035dac439dc1aeb3b5598a0f00000000001');
  assert.equal(b58encode(b58decode(WSOL)),WSOL);
  assert.equal(b58encode(Buffer.alloc(32)),'1'.repeat(32));
  assert.equal(TRADE_DISC,'bddb7fd34ee661ee');
  assert.equal(PUMP_ID,'6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P');
});

test('L2. a TradeEvent becomes mint, side, user, SOL (9 decimals), tokens (6 decimals) and a price; bad data is refused with a reason',()=>{
  const t=parseTradeEvent(event({sol:1.5,tokens:2e6,buy:true}));
  assert.equal(t.mint,MINT);assert.equal(t.wallet,USER);assert.equal(t.side,'buy');
  assert.equal(t.sol,1.5);assert.equal(t.tokens,2e6);assert.ok(Math.abs(t.price-0.75e-6)<1e-18);
  assert.equal(parseTradeEvent(event({buy:false})).side,'sell');
  assert.equal(parseTradeEvent(event({disc:'0011223344556677'})).refused,'not a trade event');
  assert.equal(parseTradeEvent(Buffer.alloc(50).toString('base64')).refused,'not a trade event');
  const short=Buffer.from(event(),'base64').subarray(0,60).toString('base64');
  assert.equal(parseTradeEvent(short).refused,'bad data');
  const flag=Buffer.from(event(),'base64');flag[56]=7;
  assert.equal(parseTradeEvent(flag.toString('base64')).refused,'bad data');
  assert.equal(parseTradeEvent(event({sol:0})).refused,'bad data');
  assert.equal(parseTradeEvent('not base64 !!').refused,'not a trade event');
});

test('L3. only events printed by the Pump program count; the mint comes from the event; each event is keyed by signature and position',()=>{
  const sig='S'.repeat(88);
  const ok=parseLogs(pumpLogs(event({mint:MINT}),event({mint:keyOf(11)})),sig);
  assert.equal(ok.trades.length,2);
  assert.deepEqual(ok.trades.map(t=>t.mint),[MINT,keyOf(11)]);
  assert.notEqual(ok.trades[0].sig,ok.trades[1].sig);
  assert.ok(ok.trades[0].sig.startsWith(sig+':'));
  // another program prints a copy of a trade event: refused
  const fake=parseLogs([`Program ${OTHER} invoke [1]`,'Program data: '+event(),`Program ${OTHER} success`],sig);
  assert.equal(fake.trades.length,0);assert.ok(fake.refused.includes('trade event printed by another program'));
  // Pump called from a router (depth 2): its own line counts, the router's own line does not
  const nested=parseLogs([`Program ${OTHER} invoke [1]`,`Program ${PUMP_ID} invoke [2]`,'Program data: '+event(),`Program ${PUMP_ID} success`,
    'Program data: '+event({mint:keyOf(12)}),`Program ${OTHER} success`],sig);
  assert.deepEqual(nested.trades.map(t=>t.mint),[MINT]);
  // a log message that says "success" does not pop the stack
  const noisy=parseLogs([`Program ${PUMP_ID} invoke [1]`,'Program log: success','Program data: '+event(),`Program ${PUMP_ID} success`],sig);
  assert.equal(noisy.trades.length,1);
});

// A fake Solana websocket. Every call to fetch is a failure: the feed must not need it.
function wire(){
  const socks=[],calls=[];
  class WS{constructor(u){this.u=u;this.sent=[];this.readyState=0;socks.push(this);}send(m){this.sent.push(JSON.parse(m));}close(){}}
  const real=globalThis.fetch;globalThis.fetch=async(...a)=>{calls.push(a);throw Error('no network in tests');};
  const f=createFeed(),got=[];
  const link=startFeed(f,{WS,held:()=>MINT,wait:()=>{},rand:()=>0.5,onTrade:m=>got.push(m)});
  f.addToken({mint:MINT,curve:null,creator:null});
  const rpc=socks.find(s=>s.u.includes('solana'));rpc.readyState=1;rpc.onopen();
  const sub=rpc.sent.find(m=>m.method==='logsSubscribe');
  rpc.onmessage({data:JSON.stringify({jsonrpc:'2.0',id:sub.id,result:77})});
  const notify=(logs,sig='A'.repeat(88),err=null)=>rpc.onmessage({data:JSON.stringify({jsonrpc:'2.0',method:'logsNotification',
    params:{subscription:77,result:{context:{slot:1},value:{signature:sig,err,logs}}}})});
  return {f,link,notify,got,calls,done(){link.stop();globalThis.fetch=real;}};
}

test('L4. a logsNotification stores the trade without any network call; a repeat, a failed tx and a foreign program store nothing',()=>{
  const w=wire();
  try{
    w.f.setSolUsd(100);
    w.notify(pumpLogs(event({mint:MINT,sol:1,tokens:1e6})));
    assert.equal(w.f.trades(MINT).length,1);
    assert.deepEqual(w.got,[MINT],'the exit check is woken for the coin');
    w.notify(pumpLogs(event({mint:MINT,sol:1,tokens:1e6})));              // same signature and position again
    assert.equal(w.f.trades(MINT).length,1,'duplicate');
    w.notify(pumpLogs(event()),'B'.repeat(88),{InstructionError:[0,'x']});
    w.notify([`Program ${OTHER} invoke [1]`,'Program data: '+event(),`Program ${OTHER} success`],'C'.repeat(88));
    assert.equal(w.f.trades(MINT).length,1);
    assert.equal(w.calls.length,0,'getTransaction (any fetch) is never called');
    assert.ok(w.f.quote(MINT).priceAt>0);
  }finally{w.done();}
});

test('L5. the trade is stored under the mint inside the event, even when it was found through another coin\'s watch',()=>{
  const w=wire();
  try{
    w.notify(pumpLogs(event({mint:keyOf(21)})));
    assert.equal(w.f.trades(MINT).length,0);assert.equal(w.f.trades(keyOf(21)).length,1);
  }finally{w.done();}
});

test('L6. "Feed live" needs a stored trade in the last 30 s; connected with no trades is FEED BLIND and buys nothing',()=>{
  const f=createFeed();f.setSolUsd(100);
  f.setLink('portal',true,'ok');f.setLink('rpc',true,'ok');f.touch();
  assert.equal(f.status().up,false,'links up and messages arriving, but no trade');
  assert.match(feedLine(f.status()),/FEED BLIND: connected, but no trades/);
  assert.deepEqual(entryOpts(false,f.status()),{fresh:true,feedDown:true});
  assert.equal(f.ingest({sig:'x'.repeat(60),mint:MINT,wallet:USER,side:'buy',sol:1,tokens:1e6,price:1e-6,time:Date.now()-1000}),true);
  assert.equal(f.status().up,true);assert.match(feedLine(f.status()),/Feed live/);
  // The real failure: the new-coin stream keeps talking, the last stored trade is 145 s old.
  const clock=installClock(Date.now());
  try{
    f.touch();clock.set(Date.now()+145000);f.touch();
    assert.equal(f.status().up,false);
    assert.match(feedLine(f.status()),/FEED BLIND.*145 s/);
  }finally{clock.restore();}
  f.setLink('rpc',false,'closed');
  assert.match(feedLine(f.status()),/FEED DOWN/,'a dropped link is still DOWN, not blind');
});
