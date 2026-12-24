import test from 'node:test';
import assert from 'node:assert/strict';
import {nextBot,botGate,botView} from '../botmode.mjs';
import {booksPaper,booksBot,booksLine} from '../books.mjs';
import {botBook} from '../usdcbot.mjs';

const ok={bot:false,armedOk:true,owner:true,gate:{ok:true},ack:true,open:false};
test('the bot turns on only when armed, signed in as owner, gate open and the risks are ticked',()=>{
  assert.equal(nextBot(ok).bot,true);
  assert.equal(nextBot({...ok,armedOk:false}).bot,false);
  assert.equal(nextBot({...ok,owner:false}).bot,false);assert.equal(nextBot({...ok,owner:undefined}).bot,false);
  assert.equal(nextBot({...ok,gate:{ok:false,reason:'Need 200 paper closes (have 3)'}}).bot,false);
  assert.match(nextBot({...ok,gate:{ok:false,reason:'Need 200 paper closes (have 3)'}}).say,/Need 200/);
  assert.equal(nextBot({...ok,ack:false}).bot,false);assert.equal(nextBot({...ok,ack:'yes'}).bot,false);
});
test('back to paper is always allowed, except while real money is open',()=>{
  assert.equal(nextBot({...ok,bot:true,ack:false,armedOk:false,owner:false}).bot,false);
  assert.equal(nextBot({...ok,bot:true,open:true}).bot,true);
});
test('the owner can lower the paper gate only on the server, and only to 0-199 closes',()=>{
  const g={ok:false,closes:5,net:-1,reason:'Need 200 paper closes (have 5)'};
  assert.equal(botGate(g,{}).ok,false);
  assert.equal(botGate(g,{BOT_MIN_CLOSES:'5'}).ok,true);
  assert.equal(botGate(g,{BOT_MIN_CLOSES:'6'}).ok,false);
  for(const v of [' ','\t','\n','0x5','1e1','+5','200 '])assert.equal(botGate(g,{BOT_MIN_CLOSES:v}).ok,false,JSON.stringify(v)+' is no number the owner set');
  assert.equal(botGate(g,{BOT_MIN_CLOSES:' 5 '}).ok,true,'spaces around a real number do no harm');
  for(const v of ['200','-1','x','1.5'])assert.equal(botGate(g,{BOT_MIN_CLOSES:v}).ok,false,v);
});
test('the bot view shows only the bot book',()=>{
  const b=botBook();b.log.push({side:'buy',mint:'M',qty:2,usdc:1,price:0.5,fee:0.00001,signature:'s'},{side:'sell',mint:'M',qty:2,usdc:1.2,price:0.6,fee:0.00001,pnl:0.2,signature:'t'});
  const v=botView(b,{on:true,armed:true,address:'A',funds:{sol:0.1,usdc:5},gate:{ok:true,reason:'ok',closes:200}});
  assert.equal(v.closed,1);assert.equal(v.wins,1);assert.equal(v.net,0.2);assert.deepEqual(v.curve,[0,0.2]);assert.equal(v.log[0].side,'sell');
});
const P=(o={})=>({time:1,mode:'paper',mint:'M',reason:'r',...o});
test('paper books: cash, open position and closed trades must add up to the log',()=>{
  const log=[P({side:'buy',qty:100,price:0.04,fee:0.2}),P({side:'sell',qty:100,price:0.05,fee:0.25})];
  const cash=55-(4+0.2)+(5-0.25);
  assert.equal(booksPaper({cash,log,pos:null},55).ok,true);
  const bad=booksPaper({cash:cash+1,log,pos:null},55);
  assert.equal(bad.ok,false);assert.match(bad.problems[0],/cash is/);assert.match(booksLine(bad),/DO NOT ADD UP/);
  assert.equal(booksPaper({cash,log:log.slice(0,1),pos:null},55).ok,false,'open buy but no position');
  assert.equal(booksPaper({cash:50.8,log:log.slice(0,1),pos:{mint:'M',qty:100}},55).ok,true);
  assert.equal(booksPaper({cash,log,pos:{mint:'M',qty:1}},55).ok,false,'position with no open buy');
  const noStart=booksPaper({cash:1,log,pos:null},undefined);assert.equal(noStart.ok,true);assert.match(booksLine(noStart),/cash not checked/);
});
test('bot books: position, profit and spent today must match the log',()=>{
  const now=Date.now(),b=botBook();
  b.log.push({time:now,side:'buy',mint:'M',qty:2,usdc:1,signature:'a'},{time:now,side:'sell',mint:'M',qty:2,usdc:1.2,pnl:0.2,signature:'b'});
  b.daily=0.2;b.spent=1;
  assert.equal(booksBot(b,now).ok,true);
  b.daily=0.5;assert.match(booksBot(b,now).problems[0],/today's profit/);
  b.daily=0.2;b.spent=2;assert.match(booksBot(b,now).problems[0],/spent today/);
  b.spent=1;b.pos={mint:'M'};assert.equal(booksBot(b,now).ok,false);
  b.pos=null;b.pending={side:'buy',usd:1,signature:'c'};b.spent=2;assert.equal(booksBot(b,now).ok,true,'a waiting buy counts as spent');
  b.log[1].pnl=0.9;assert.match(booksBot(b,now).problems.join(),/profit does not equal/);
});
