// The Vercel wrapper (api/index.mjs): it must start the real worker and pass each address to its desk.
// The stand-in for Vercel here does what vercel.json does: it calls the function with req.query.p set from the address asked for.
// Real network is off (GHOST_FEED=off), so the desk answers with DEX Screener prices only and makes no buys.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import handler,{stopWorker} from '../api/index.mjs';

test('vercel wrapper: the real desk answers through the function',async t=>{
  const front=http.createServer((req,res)=>{const u=new URL(req.url,'http://x');req.query={p:u.searchParams.get('p')??u.pathname.slice(1)};handler(req,res);});
  await new Promise(r=>front.listen(0,'127.0.0.1',r));
  t.after(()=>{front.close();stopWorker();});
  const base='http://127.0.0.1:'+front.address().port;
  const get=path=>fetch(base+path);
  const post=(path,headers={})=>fetch(base+path,{method:'POST',headers});

  const health=await get('/api/index?p=health');
  assert.equal(health.status,200);
  assert.equal(await health.text(),'ok');
  const page=await get('/api/index?p=/');
  assert.equal(page.status,200);
  const html=await page.text();
  assert.match(html,/Ghost Dip Desk/);
  assert.match(html,/id="botcard"/,'the page is the real desk page');
  const logo=await get('/api/index?p=logo');
  assert.equal(logo.status,200);
  assert.equal(logo.headers.get('content-type'),'image/jpeg');
  const vendor=await get('/api/index?p=vendor/solana-web3.min.js');
  assert.ok([200,404].includes(vendor.status),'a library file is served or answered 404, never a crash');
  // Status with no key: a visitor's view. It must never carry the bot's details.
  const status=await post('/api/index?p=status');
  assert.equal(status.status,200);
  const s=await status.json();
  assert.equal(s.viewer,'public');
  assert.equal(s.bot,null);
  assert.equal(typeof s.cash,'number');
  // The desk's own refusals stay: no Start from a visitor, no unknown address.
  assert.equal((await post('/api/index?p=start')).status,403);
  assert.equal((await post('/api/index?p=nope')).status,404);
  assert.equal((await get('/api/index?p=nope')).status,405,'a GET that is not a page is refused');
});
