import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {record,portfolioView,MAX_POINTS} from '../portfolio.mjs';
import {book} from '../strategy.mjs';
import {desk} from '../desk.mjs';
import {createAuth,b58enc} from '../auth.mjs';

const MIN=60000,HOUR=3600000,DAY=86400000,T=1800000000000,mint='A'.repeat(44);
const fresh=()=>({paper:book(55),ai:{spent:0},bot:{pos:null,log:[]}});
const open=b=>{b.cash=50;b.pos={mint,qty:100,price:0.05,cost:5,time:T};};

test('a point a minute while running, none when stopped, one at every open and close',()=>{
  const s=fresh();
  assert.equal(record(s,{now:T,running:false}),false,'stopped: nothing');
  assert.equal(record(s,{now:T,running:true}),true);
  assert.equal(record(s,{now:T+MIN-1,running:true}),false);
  assert.equal(record(s,{now:T+MIN,running:true}),true);
  open(s.paper);
  assert.equal(record(s,{now:T+MIN+1,running:true,price:0.06}),true,'open');
  assert.deepEqual(s.history.at(-1),{t:T+MIN+1,cash:50,pos:6,total:56});
  s.paper.pos=null;s.paper.cash=57;
  assert.equal(record(s,{now:T+MIN+2,running:false}),true,'close is recorded even just after a Stop');
  assert.equal(s.history.at(-1).total,57);
});

test('the last known price is kept across a restart; bot mode adds the wallet balance',()=>{
  const s=fresh();open(s.paper);
  record(s,{now:T,running:true,price:0.07});
  const back=JSON.parse(JSON.stringify(s));
  record(back,{now:T+MIN,running:true,botOn:true,botUsdc:12.5});
  assert.equal(back.history.length,2);
  assert.equal(back.history[1].total,57,'0.07 x 100 + 50, not the entry price');
  assert.equal(back.history[1].bot,12.5);
  assert.ok(!('bot' in back.history[0]));
});

test('capped: a point a minute for 2 days, then one an hour, at most 5,000',()=>{
  const s=fresh();
  for(let i=0;i<=4*1440;i++)record(s,{now:T+i*MIN,running:true});
  const end=T+4*DAY,old=s.history.filter(p=>p.t<end-2*DAY),recent=s.history.filter(p=>p.t>=end-2*DAY);
  assert.equal(recent.length,2881);
  assert.equal(new Set(old.map(p=>Math.floor(p.t/HOUR))).size,old.length,'one an hour');
  assert.ok(old.length>=48&&old.length<=50);
  s.history=Array.from({length:6000},(_,i)=>({t:T+i*HOUR,cash:1,pos:0,total:1}));
  record(s,{now:T+6000*HOUR,running:true});
  assert.equal(s.history.length,MAX_POINTS);assert.equal(MAX_POINTS,5000);
  assert.equal(s.history.at(-1).t,T+6000*HOUR,'the newest is kept');
});

test('the view: exact numbers, ranges, thinning, position, trades and stats',()=>{
  const s=fresh();s.ai.spent=0.02;
  s.history=[[T-2*HOUR,100],[T-30*MIN,80],[T-20*MIN,120],[T-10*MIN,90],[T,110]].map(([t,total])=>({t,cash:total,pos:0,total}));
  const f=(side,price,qty,fee,reason)=>({time:T,mode:'paper',side,mint,qty,price,fee,reason});
  s.paper.log=[f('buy',1,4.8,0.2,'entry'),f('sell',1.5,4.8,0.1,'profit'),f('buy',1,4.8,0.2,'entry'),f('sell',0.9,4.8,0.1,'stop')];
  s.paper.pos={mint,qty:100,price:0.05,cost:5,time:T};
  s.marks={paper:{mint,price:0.06,at:T}};
  const v=portfolioView(s,'1h',{now:T});
  assert.deepEqual(v.points.map(p=>p.total),[80,120,90,110]);
  assert.deepEqual(Object.keys(v.points[0]),['t','total']);
  assert.deepEqual([v.start,v.now,v.change,v.changePct,v.high,v.low,v.maxDrawdownPct],[80,110,30,37.5,120,80,25]);
  assert.equal(portfolioView(s,'all',{now:T}).start,100);
  assert.equal(v.position.coin,mint);assert.equal(v.position.entry,0.05);assert.equal(v.position.size,5);
  assert.equal(v.position.stop,0.046);assert.equal(v.position.takeProfit,0.0575);
  assert.equal(v.position.unrealized,Number((0.06*100*0.99*0.9775-0.02-5).toFixed(6)));
  assert.deepEqual(v.trades[0],{coin:mint,side:'long',entry:1,exit:0.9,net:-0.78,reason:'stop',time:T});
  assert.deepEqual(v.stats,{trades:2,wins:1,losses:1,winRate:50,net:1.32,aiCost:0.02,netAfterAi:1.3,best:2.1,worst:-0.78});
  assert.ok(!('bot' in v));
  s.history=Array.from({length:1000},(_,i)=>({t:T-(999-i)*MIN,total:i}));
  const thin=portfolioView(s,'all',{now:T});
  assert.equal(thin.points.length,300);assert.equal(thin.points[0].total,0);assert.equal(thin.points.at(-1).total,999);
  s.paper.log=Array.from({length:120},(_,i)=>f(i%2?'sell':'buy',1,1,0,'x'));
  assert.equal(portfolioView(s,'all',{now:T}).trades.length,50);
});

test('nothing recorded: values are null, never made up',()=>{
  const v=portfolioView(fresh(),'1d',{now:T});
  assert.deepEqual([v.points,v.start,v.now,v.change,v.changePct,v.high,v.low,v.maxDrawdownPct,v.position,v.stats.winRate,v.stats.best],[[],null,null,null,null,null,null,null,null,null,null]);
});

test('GET /portfolio: a visitor and the admin link never get bot data; the owner wallet does',async t=>{
  const pair=generateKeyPairSync('ed25519'),address=b58enc(pair.publicKey.export({format:'der',type:'spki'}).subarray(-32));
  const auth=createAuth({owner:address}),ADMIN='test-admin-key-0123456789abcdef';
  const s=fresh();s.history=[{t:Date.now(),cash:55,pos:0,total:55,bot:1234.5}];
  s.bot={pos:{mint:'B'.repeat(44),qty:1,price:1,cost:1,time:T},log:[{side:'buy',mint:'B'.repeat(44),usdc:1,price:1,qty:1,time:T,signature:'S'.repeat(80)}]};
  const d=await desk(0,()=>({}),()=>{},{hosted:true,adminKey:ADMIN,auth,portfolio:(range,owner)=>portfolioView(s,range,{owner})});
  t.after(()=>d.server.close());
  const get=(q,tok)=>fetch('http://127.0.0.1:'+d.server.address().port+'/portfolio'+q,{headers:tok?{authorization:'Bearer '+tok}:{}});
  for(const tok of ['',ADMIN,'wrong']){
    const r=await get('?range=1d',tok),text=await r.text();
    assert.equal(r.status,200);assert.equal(JSON.parse(text).now,tok===ADMIN?55:undefined,'the value history needs a login');
    for(const word of ['bot','1234.5','B'.repeat(44),'S'.repeat(80)])assert.ok(!text.includes(word),'leaked '+word.slice(0,8));
  }
  const nonce=auth.challenge(),token=auth.login({address,nonce:nonce.nonce,signature:b58enc(sign(null,Buffer.from(nonce.message),pair.privateKey))});
  const own=await (await get('',token)).json();
  assert.equal(own.bot.now,1234.5);assert.equal(own.bot.position.coin,'B'.repeat(44));
  assert.equal((await get('?range=5y')).status,400);
});
