// The owner stays signed in: after a restart of the server and for 30 days after the last visit. The server file holds no usable login.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createAuth,b58enc} from '../auth.mjs';
import {desk} from '../desk.mjs';
const LINK='test-admin-key-0123456789abcdef',DAY=864e5; // made up
const person=()=>{const p=generateKeyPairSync('ed25519');return {address:b58enc(p.publicKey.export({format:'der',type:'spki'}).subarray(-32)),sign:m=>b58enc(sign(null,Buffer.from(m),p.privateKey))};};
const me=person(),other=person();
const login=(a,who=me)=>{const c=a.challenge();return a.login({address:who.address,nonce:c.nonce,signature:who.sign(c.message)});};
const shelf=()=>{const s={text:null,writes:0,load:()=>JSON.parse(s.text),save:o=>{s.text=JSON.stringify(o);s.writes++;}};return s;};
test('Y1. a sign-in survives a restart; what is stored cannot be used to sign in; another owner wallet ends it',()=>{
  const keep=shelf(),a=createAuth({owner:me.address,keep}),t=login(a);assert.ok(t);assert.ok(!keep.text.includes(t),'never the token itself');
  const b=createAuth({owner:me.address,keep});assert.equal(b.isSession(t),true);
  for(const x of [...keep.text.matchAll(/[0-9a-f]{64}/g)])assert.equal(b.isSession(x[0]),false,'the stored value is no token');
  assert.equal(createAuth({owner:other.address,keep}).isSession(t),false);
  assert.equal(createAuth({owner:me.address}).isSession(t),false,'nothing stored: as before');
});
test('Y2. it lasts 30 days after the last visit, and a visit does not write the file each time',()=>{
  let t=1e12;const keep=shelf(),opt={owner:me.address,keep,sessionMs:30*DAY,renew:true,now:()=>t},a=createAuth(opt),token=login(a),w=keep.writes;
  for(let i=0;i<500;i++)a.isSession(token);assert.equal(keep.writes,w);
  for(let i=0;i<5;i++){t+=20*DAY;assert.equal(a.isSession(token),true);}
  assert.equal(createAuth(opt).isSession(token),true,'the longer time is stored too');
  t+=30*DAY+1;assert.equal(a.isSession(token),false);assert.equal(createAuth(opt).isSession(token),false);
});
test('Y3. signing out ends every sign-in, also after a restart; a damaged or unwritable file never lets anyone in and never stops the server',()=>{
  const keep=shelf(),a=createAuth({owner:me.address,keep}),t1=login(a),t2=login(a);
  a.logout();for(const x of [a,createAuth({owner:me.address,keep})])for(const t of [t1,t2])assert.equal(x.isSession(t),false);
  for(const text of ['','{','null','[]','{"owner":1}',JSON.stringify({owner:me.address,sessions:[['x',9e15],[null,1],7,['a'.repeat(64),9e15]]})]){const b=createAuth({owner:me.address,keep:{load:()=>JSON.parse(text),save(){}}});for(const t of ['x','a'.repeat(64),'null',''])assert.equal(b.isSession(t),false);}
  const c=createAuth({owner:me.address,keep:{load(){throw Error('no file');},save(){throw Error('disk full');}}}),t=login(c);assert.equal(c.isSession(t),true,'signed in until the next restart');
});
test('Y4. only a signed-in wallet can sign out; the private link, a stranger and another website cannot',async t=>{
  const a=createAuth({owner:me.address}),{server,url}=await desk(0,()=>({cash:55}),()=>{},{hosted:true,adminKey:LINK,auth:a});t.after(()=>server.close());
  const token=login(a),out=h=>fetch(new URL('/auth/logout',url),{method:'POST',headers:h}).then(r=>r.status);
  assert.equal(await out({}),403);assert.equal(await out({authorization:'Bearer '+LINK}),403);
  assert.equal(await out({authorization:'Bearer '+token,origin:'https://evil.example'}),403);assert.equal(a.isSession(token),true);
  assert.equal(await out({authorization:'Bearer '+token}),200);assert.equal(a.isSession(token),false);
});
test('Y5. the real worker: signed in before a restart, still signed in after it, and signed out for good after Sign out',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'gd-stay-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const run=async()=>{
    const child=spawn(process.execPath,['--import','data:text/javascript,globalThis.fetch=async()=>{throw Error("no network in this test")}','runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),
      env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_LOCK_FILE:join(tmpdir(),'gd-stay-'+process.pid+'-'+Math.random()+'.lock'),GHOST_DATA_DIR:dir,PORT:'0',GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_AI:'off',TRADING_MODE:'paper',GHOST_ADMIN_KEY:LINK,OWNER_WALLET:me.address}});
    t.after(()=>child.kill('SIGKILL'));let out='';
    const port=await new Promise((ok,no)=>{const timer=setTimeout(()=>no(Error('no desk: '+out)),10000),read=d=>{out+=d;const m=out.match(/Hosted desk on port (\d+)/);if(m){clearTimeout(timer);ok(m[1]);}};child.stdout.on('data',read);child.stderr.on('data',read);child.on('exit',()=>no(Error('ended: '+out)));});
    const post=async(path,token,body)=>(await fetch('http://127.0.0.1:'+port+path,{method:'POST',headers:token?{authorization:'Bearer '+token}:{},body:body&&JSON.stringify(body)})).json();
    return {post,out:()=>out,mine:async tok=>'mySol' in await post('/status',tok),end:()=>new Promise(r=>{child.on('exit',r);child.kill('SIGTERM');})};
  };
  let w=await run();const c=await w.post('/auth/challenge'),{token}=await w.post('/auth/login',null,{address:me.address,nonce:c.nonce,signature:me.sign(c.message)});
  assert.equal(await w.mine(token),true);
  const f=join(dir,'signin.json');assert.ok(!readFileSync(f,'utf8').includes(token)&&!w.out().includes(token));assert.equal(statSync(f).mode&0o77,0,'only the server may read it');
  await w.end();w=await run();assert.equal(await w.mine(token),true,'still signed in after a restart');assert.equal(await w.mine('0'.repeat(64)),false);
  await w.post('/auth/logout',token);assert.equal(await w.mine(token),false);await w.end();
  w=await run();assert.equal(await w.mine(token),false);await w.end();
});
test('Y6. Sign out holds on a full disk: the stored list is deleted instead; if that fails too it does not claim to have worked',async t=>{
  const s=shelf(),full={...s,load:()=>JSON.parse(s.text),save(){throw Error('disk full');},drop(){s.text=null;}},t1=login(createAuth({owner:me.address,keep:s}));
  const a=createAuth({owner:me.address,keep:full});assert.equal(a.isSession(t1),true);assert.equal(a.logout(),true);assert.equal(createAuth({owner:me.address,keep:s}).isSession(t1),false);
  const t2=login(createAuth({owner:me.address,keep:s})),stuck=createAuth({owner:me.address,keep:{...full,drop(){throw Error('no');}}});
  const {server,url}=await desk(0,()=>({cash:55}),()=>{},{hosted:true,adminKey:LINK,auth:stuck});t.after(()=>server.close());
  assert.equal((await fetch(new URL('/auth/logout',url),{method:'POST',headers:{authorization:'Bearer '+t2}})).status,500);assert.equal(stuck.isSession(t2),true,'still signed in, as the page says');
});
test('Y7. changing the owner wallet ends the old sign-ins for good, also when it is changed back',()=>{
  for(const next of [other.address,'']){const keep=shelf(),t=login(createAuth({owner:me.address,keep}));createAuth({owner:next,keep});assert.equal(createAuth({owner:me.address,keep}).isSession(t),false);}
});
