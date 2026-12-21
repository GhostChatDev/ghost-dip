import test from 'node:test';
import assert from 'node:assert/strict';
import {desk,report} from '../desk.mjs';
import {book,step} from '../strategy.mjs';

test('paper dashboard reports settled returns after both fees and separates open value',async()=>{
  const b=book(55),mint='A'.repeat(44);
  const cycle=cap=>{
    const q={mint,cap,price:cap/1e9,at:Date.now(),buys:22,sells:5,volume:800,change:5};
    return step(b,[q],()=>true,()=>q,()=>true);
  };
  await cycle(9000);await cycle(10000);
  assert.equal(report(b,[]).realized,0);
  assert.equal(report(b,[]).open,null);
  await cycle(35000);
  const r=report(b,[]);
  assert.ok(Math.abs(r.realized-(b.cash-55))<1e-8);
  assert.equal(r.closed,1);assert.equal(r.journal.length,2);
});

test('local desk requires its session and only dispatches paper controls',async t=>{
  const actions=[];
  const {server,url}=await desk(0,()=>({cash:55}),cmd=>actions.push(cmd));
  t.after(()=>server.close());
  const u=new URL(url),key=u.hash.slice(1);
  const call=(cmd,token=key,origin=u.origin)=>fetch(u.origin+'/'+cmd,{method:'POST',headers:{authorization:'Bearer '+token,origin}});
  assert.equal((await call('start','bad')).status,403);
  assert.equal((await call('start',key,'https://example.org')).status,403);
  for(const cmd of ['live','ai','quit'])assert.equal((await call(cmd)).status,404);
  for(const cmd of ['start','status','stop'])assert.equal((await (await call(cmd)).json()).cash,55);
  assert.deepEqual(actions,['start','stop']);
});
