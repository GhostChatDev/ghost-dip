// Review fixes for the Vercel wrapper (api/index.mjs). No network, no real Vercel.
// 1. A start that times out kills its child and clears itself, so the next request tries again.
// 2. The visitor's whole query string reaches the desk, not only the address.
// 3. vercel.json ships the worker, the desk code and the vendor files inside the function, and serves nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {deskPath,startWorker,stopWorker,runnerPath,findRunner,forward} from '../api/index.mjs';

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

test('an encoded address is passed on as the visitor wrote it, never decoded',()=>{
  // Before: `%20` became a space, which made http.request throw ERR_UNESCAPED_CHARACTERS, and `%3F` became a second query string.
  assert.equal(deskPath('/api/index?p=foo%20bar'),'/foo%20bar');
  assert.equal(deskPath('/api/index?p=status%3Fx=1'),'/status%3Fx=1');
  assert.equal(deskPath('/api/index?p=a%23b'),'/a%23b');
  // An address that arrives with a raw space (or any other unsafe character) is encoded, so the request line is valid.
  assert.equal(deskPath('/api/index?p=foo bar'),'/foo%20bar');
  assert.equal(deskPath('/api/index?p=caf%C3%A9 x'),'/caf%C3%A9%20x');
  assert.equal(deskPath('/api/index?p=a&c=d e'),'/a?c=d%20e');
  // A question mark inside a query value is part of that value (the query starts at the first `?` only): nothing is dropped.
  // Before: the address was cut at the second `?`, so `next=/a?b=1&c=2` reached the desk as `next=/a`.
  assert.equal(deskPath('/api/index?p=auth/login&next=/a?b=1&c=2'),'/auth/login?next=/a?b=1&c=2');
  assert.equal(deskPath('/api/index?next=/a?b=1&c=2&p=auth/login'),'/auth/login?next=/a?b=1&c=2');
  // A host that encodes the slash inside its own route value still means the same address: `/usdc%2Fstart` is `/usdc/start`.
  // Before: it reached the desk unchanged and every address with a slash (auth, usdc, vendor files) answered 404.
  assert.equal(deskPath('/api/index?p=usdc%2Fstart'),'/usdc/start');
  assert.equal(deskPath('/api/index?p=auth%2Flogin&x=1'),'/auth/login?x=1');
  assert.equal(deskPath('/api/index?p=vendor%2Fsolana-web3.min.js'),'/vendor/solana-web3.min.js');
  // Only the host's slash encoding is undone. An escape that stands for something not allowed in an address is never turned
  // into that character: %25 (a percent sign) stays, so a double-encoded slash stays encoded and is refused by the desk.
  assert.equal(deskPath('/api/index?p=usdc%252Fstart'),'/usdc%252Fstart');
  assert.equal(deskPath('/api/index?p=a%2Fb%20c'),'/a/b%20c');
  // In the address itself a question mark is not allowed: it would start a query the visitor never asked for, so it stays encoded.
  assert.equal(deskPath('/api/index?p=a?b=1&c=2'),'/a%3Fb=1?c=2');
  assert.equal(deskPath('/api/index?p=a%3Fb%3D1%26c%3D2'),'/a%3Fb%3D1%26c%3D2');
  // The route's own `p` decides the address; a second `p` (the visitor's) is dropped and never reaches the desk.
  assert.equal(deskPath('/api/index?p=status&p=start'),'/status');
  // The visitor's own address sent straight to the function (no host route, so there is no route parameter): the address is
  // the path, and a `p` the visitor wrote in the query is the visitor's own parameter: it is dropped and never picks the address.
  // Before: `/status?p=start` became `/start` (the bot's start address) and `/auth/login?...` became `//auth/login?...`.
  assert.equal(deskPath('/status?p=start'),'/status');
  assert.equal(deskPath('/status?p=start&x=1'),'/status?x=1');
  assert.equal(deskPath('/auth/login?next=/a?b=1&c=2'),'/auth/login?next=/a?b=1&c=2');
  assert.equal(deskPath('/auth/login'),'/auth/login');
  // Every answer is a request line http.request accepts: no space, no control character, nothing outside ASCII.
  for(const u of ['/api/index?p=foo%20bar','/api/index?p=status%3Fx=1','/api/index?p=foo bar','/api/index?p=café','/api/index?p=a\tb','/api/index?p=x&y=1 2'])
    assert.match(deskPath(u),/^[\x21-\x7E]*$/,u+' gives a valid request line: '+deskPath(u));
});

test('a request http.request refuses never crashes the function: the caller gets an answer',async()=>{
  // No desk is needed: one failure happens before anything is sent, the other when nothing listens on the port.
  const call=(method,url)=>new Promise((resolve,reject)=>{
    const req=new PassThrough();req.method=method;req.url=url;req.headers={};req.end();
    const res={statusCode:0,body:'',headersSent:false,setHeader(){},writeHead(c){this.statusCode=c;this.headersSent=true;return this;},end(t=''){this.body+=t;resolve(this);}};
    try{forward(1,req,res);}catch(e){reject(e);}
  });
  // Before: a raw space in the address made http.request throw ERR_UNESCAPED_CHARACTERS out of the function (a crashed or
  // hanging request with no answer). Now the address is encoded and sent, so the caller gets the "desk not reachable" answer.
  const spaced=await call('GET','/api/index?p=foo bar');
  assert.equal(spaced.statusCode,502);assert.match(spaced.body,/could not be reached/);
  // A method name with a space cannot be sent at all: answered with 400, not thrown.
  const badMethod=await call('BAD METHOD','/api/index?p=health');
  assert.equal(badMethod.statusCode,400);assert.match(badMethod.body,/could not be passed to the desk/);
  // A normal request to a port where nothing listens: 502 from the error handler, not a crash.
  const down=await call('GET','/api/index?p=health');
  assert.equal(down.statusCode,502);assert.match(down.body,/could not be reached/);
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
