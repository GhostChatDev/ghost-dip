import test from 'node:test';
import assert from 'node:assert/strict';
import {nextMode} from '../mode.mjs';
import {desk} from '../desk.mjs';

const ok={live:false,armedOk:true,gate:{ok:true},hosted:false,ack:true};

test('real turns on only when armed, gate open, local, and risks accepted',()=>{
  assert.equal(nextMode(ok).live,true);
  assert.equal(nextMode({...ok,armedOk:false}).live,false);
  assert.equal(nextMode({...ok,gate:{ok:false,reason:'needs 200 closes'}}).live,false);
  assert.match(nextMode({...ok,gate:{ok:false,reason:'needs 200 closes'}}).say,/needs 200 closes/);
  assert.equal(nextMode({...ok,hosted:true}).live,false);
  assert.equal(nextMode({...ok,ack:false}).live,false);
  assert.equal(nextMode({...ok,ack:undefined}).live,false);
});

test('going back to paper is always allowed',()=>{
  assert.equal(nextMode({...ok,live:true,ack:false,armedOk:false}).live,false);
});

test('the desk passes the risk tick to the control only when the header says accepted',async t=>{
  const seen=[];
  const {server,url}=await desk(0,()=>({}),(cmd,extra)=>seen.push([cmd,extra?.ack]));
  t.after(()=>server.close());
  const u=new URL(url),key=u.hash.slice(1);
  const call=ack=>fetch(u.origin+'/mode',{method:'POST',headers:{authorization:'Bearer '+key,origin:u.origin,...(ack?{'x-risk-ack':ack}:{})}});
  await call();await call('accepted');await call('yes');
  assert.deepEqual(seen,[['mode',false],['mode',true],['mode',false]]);
});

test('in real mode the desk reports the real book and the wallet balance, never the paper book',async()=>{
  const {viewBook}=await import('../mode.mjs');
  const {deskPage}=await import('../deskpage.mjs');
  const st={paper:{name:'paper'},live:{name:'real'}};
  assert.equal(viewBook(true,st).name,'real');
  assert.equal(viewBook(false,st).name,'paper');
  assert.match(deskPage,/s\.balanceSol\.toFixed\(4\)\+' SOL'/);
});

test('portfolio: profit curve and receipts come from real fills only; paper fills are ignored',async()=>{
  const {portfolio}=await import('../mode.mjs');
  const sig='5'.repeat(88);
  const b={halted:false,daily:-0.001,log:[
    {mode:'paper',side:'buy',mint:'P',sol:9,fee:0},{mode:'paper',side:'sell',mint:'P',sol:99,fee:0},
    {mode:'live',side:'buy',mint:'M1',sol:0.005,fee:0.00001,signature:sig,settled:1},
    {mode:'live',side:'sell',mint:'M1',sol:0.007,fee:0.00001,signature:sig,settled:2},
    {mode:'live',side:'buy',mint:'M2',sol:0.005,fee:0.00001,settled:3},
    {mode:'live',side:'sell',mint:'M2',sol:0.004,fee:0.00001,settled:4}]};
  const p=portfolio(b);
  assert.equal(p.closed,2);assert.equal(p.wins,1);
  assert.equal(p.net,0.001);
  assert.deepEqual(p.curve,[0,0.002,0.001]);
  assert.equal(p.receipts.length,4);assert.equal(p.receipts[0].side,'sell');assert.equal(p.receipts[3].signature,sig);
  assert.equal(p.limits.dailyLossSol,0.006);
  assert.equal(portfolio({log:[]}).receipts.length,0);
});

test('the page hides the scanning panels in real mode and shows receipts with a chain link',async()=>{
  const {deskPage}=await import('../deskpage.mjs');
  assert.match(deskPage,/body\.real #svc,body\.real main \.right>section:not\(#portfolio\)\{display:none\}/);
  assert.match(deskPage,/solscan\.io\/tx\//);
  assert.match(deskPage,/id="pfrisk"/);
});
