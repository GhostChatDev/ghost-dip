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
