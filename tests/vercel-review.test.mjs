// Review fixes for the Vercel wrapper (api/index.mjs). No network, no real Vercel.
// 1. A start that times out kills its child and clears itself, so the next request tries again.
// 2. The visitor's whole query string reaches the desk, not only the address.
// 3. vercel.json ships the worker, the desk code and the vendor files inside the function, and serves nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {deskPath,startWorker,stopWorker,runnerPath,findRunner} from '../api/index.mjs';

// A fake child process: it never prints "Hosted desk on port", so the start always times out.
const fakeChild=()=>{
  const c=new EventEmitter();
  c.stdout=new EventEmitter();c.stderr=new EventEmitter();c.killed=0;
  c.kill=()=>{c.killed++;return true;};
  return c;
};

test('a start that times out kills the child and the next request starts again',async()=>{
  const kids=[];
  const run=(...a)=>{const c=fakeChild();kids.push(c);return c;};
  await assert.rejects(startWorker({}, {timeoutMs:60,run}),/did not start within \d+ seconds/);
  assert.equal(kids.length,1);
  assert.equal(kids[0].killed,1,'the slow child is killed, not left running');
  // The same call again must start a second worker: the failed promise is not handed back.
  await assert.rejects(startWorker({}, {timeoutMs:60,run}),/did not start within \d+ seconds/);
  assert.equal(kids.length,2,'a later request retries');
  assert.equal(kids[1].killed,1);
});

test('a worker that is up is reused: a second request never starts a second worker',async()=>{
  const kids=[];
  const run=(...a)=>{const c=fakeChild();kids.push(c);return c;};
  const p=startWorker({}, {timeoutMs:2000,run});
  kids[0].stdout.emit('data',Buffer.from('Hosted desk on port 5001'));
  assert.equal(await p,5001);
  assert.equal(await startWorker({}, {timeoutMs:2000,run}),5001,'the same desk answers');
  assert.equal(kids.length,1,'no second worker is started');
  stopWorker();
});

test('a worker that exits after the desk is up is not kept as a dead port',async()=>{
  const c=fakeChild();
  const p=startWorker({}, {timeoutMs:2000,run:()=>c});
  c.stdout.emit('data',Buffer.from('Hosted desk on port 4321'));
  assert.equal(await p,4321);
  c.emit('exit',1);
  // After the exit a new start must try again rather than reuse the dead port.
  const c2=fakeChild();
  const p2=startWorker({}, {timeoutMs:2000,run:()=>c2});
  c2.stdout.emit('data',Buffer.from('Hosted desk on port 4322'));
  assert.equal(await p2,4322);
  stopWorker();
});

test('the whole query string goes to the desk, the route parameter p does not',()=>{
  assert.equal(deskPath('/api/index?p=usdc/start&mint=AbC&usd=1'),'/usdc/start?mint=AbC&usd=1');
  assert.equal(deskPath('/api/index?p=auth/login&x=1&x=2'),'/auth/login?x=1&x=2');
  assert.equal(deskPath('/api/index?p=/'),'/');
  assert.equal(deskPath('/api/index?p=status'),'/status');
  assert.equal(deskPath('/api/index'),'/');
  assert.equal(deskPath('/api/index?p=health&keep=1%202'),'/health?keep=1%202');
});

test('vercel.json ships the worker with the function and serves no repository file',()=>{
  const v=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
  const fn=v.functions?.['api/index.mjs'];
  assert.ok(fn,'there is a functions entry for api/index.mjs');
  const inc=typeof fn.includeFiles==='string'?fn.includeFiles:String(fn.includeFiles??'');
  assert.match(inc,/^\*\*$|\.\.\/\*\*|\*\*/,'the whole project (worker, desk code, assets/vendor) is included');
  const routes=v.routes??[];
  assert.ok(!routes.some(r=>r.handle==='filesystem'),'repository files are not served by a filesystem fallback');
  // Nothing reaches the host's file serving: every address not listed above goes to the desk, which refuses what it does not know.
  assert.deepEqual(routes[routes.length-1],{src:'^/(.*)$',dest:'/api/index?p=$1'},'the last route sends every other address to the desk');
  for(const r of routes)assert.ok(String(r.dest).startsWith('/api/index'),'every route goes to the function: '+r.src);
  assert.ok(!('builds' in v),'no builds block: the host serves no project file as a static asset');
  // The worker is found inside the function bundle, not at a path taken from outside.
  assert.ok(runnerPath.endsWith('/runner.mjs'));
  assert.equal(pathToFileURL(runnerPath).protocol,'file:');
  assert.equal(findRunner(),runnerPath,'runner.mjs sits next to the desk code the function ships');
});
