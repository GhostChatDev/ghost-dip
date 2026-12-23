import test from 'node:test';
import assert from 'node:assert/strict';
import {desk} from '../desk.mjs';

const ADMIN='test-admin-key-0123456789abcdef'; // made-up test key, 31 characters
const open=async(t,adminKey)=>{
  const actions=[];
  const d=await desk(0,()=>({cash:55}),cmd=>actions.push(cmd),{hosted:true,adminKey});
  t.after(()=>d.server.close());
  const base='http://127.0.0.1:'+d.server.address().port;
  const post=(cmd,key)=>fetch(base+'/'+cmd,{method:'POST',headers:key?{authorization:'Bearer '+key}:{}});
  return {d,base,post,actions};
};

test('H1. hosted desk: anyone can load the page, the logo and health; the paper status needs the private link',async t=>{
  const {base,post}=await open(t,ADMIN);
  assert.equal((await fetch(base+'/')).status,200);
  assert.equal((await fetch(base+'/logo')).status,200);
  assert.equal(await (await fetch(base+'/health')).text(),'ok');
  const s=await (await post('status')).json();
  assert.equal(s.cash,undefined,'a visitor gets no balance');assert.equal(s.viewer,'public');
  const own=await (await post('status',ADMIN)).json();
  assert.equal(own.cash,55);assert.equal(own.viewer,'owner');
});

test('H2. hosted desk: start and stop need the admin key; a wrong or missing key changes nothing',async t=>{
  const {post,actions}=await open(t,ADMIN);
  assert.equal((await post('start')).status,403);
  assert.equal((await post('start','wrong-key-wrong-key-wrong-key-00')).status,403);
  assert.equal((await post('stop','x')).status,403);
  assert.deepEqual(actions,[]);
  const r=await post('start',ADMIN);
  assert.equal(r.status,200);assert.equal((await r.json()).viewer,'owner');
  assert.equal((await post('stop',ADMIN)).status,200);
  assert.deepEqual(actions,['start','stop']);
});

test('H3. hosted desk: no admin key, or one under 24 characters, means nobody can start or stop',async t=>{
  for(const k of [undefined,'short-key']){
    const {d,post,actions}=await open(t,k);
    assert.equal(d.admin,false);
    assert.equal((await post('start',k??'')).status,403);
    assert.equal((await post('status')).status,200);
    assert.deepEqual(actions,[]);
  }
});

test('H4. hosted desk: live, ai and quit are never reachable, even with the admin key',async t=>{
  const {post,actions}=await open(t,ADMIN);
  for(const cmd of ['live','ai','quit'])assert.equal((await post(cmd,ADMIN)).status,404);
  assert.deepEqual(actions,[]);
});

test('H5. hosted desk: the status never includes the admin key',async t=>{
  const {post}=await open(t,ADMIN);
  assert.ok(!(await (await post('status',ADMIN)).text()).includes(ADMIN));
});
