// The smart-wallet switch on the Desk: the owner adds wallets to follow and turns the rule on or off. Only the owner's wallet session may.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync,sign} from 'node:crypto';
import * as Z from '../zone.mjs';
import {b58enc} from '../auth.mjs';
import {ask,aiDay,ROLES} from '../roles.mjs';
const W='4Nd1mYwJ1Qw7h3Cz9pXfVtK2sBgRkLmN8uEyTaHcDvZx',V='7Xb2nZxK2Rw8j4Dz1qYgWuL3tChSmMnP9vFzUbJdEwAy';
test('S1. on/off, add and remove; every answer is in words and a wrong one changes nothing',()=>{
  const s=Z.smartStart(undefined,[]);assert.deepEqual(s,{on:false,list:[]});
  let r=Z.smartEdit(s,{on:true});assert.equal(r.ok,false);assert.match(r.say,/add a wallet/i);assert.equal(s.on,false);
  r=Z.smartEdit(s,{add:{address:'not-a-wallet'}});assert.equal(r.ok,false);assert.equal(s.list.length,0);
  assert.equal(Z.smartEdit(s,{add:{address:' '+W+' ',name:'  Alice<b>  '}}).ok,true);assert.deepEqual(s.list,[{name:'Alice<b>',address:W}]);
  assert.equal(Z.smartEdit(s,{add:{address:W}}).ok,false,'not twice');
  assert.equal(Z.smartEdit(s,{on:true}).ok,true);assert.equal(s.on,true);assert.deepEqual(Z.smartList(s),s.list);
  assert.equal(Z.smartEdit(s,{on:false}).ok,true);assert.deepEqual(Z.smartList(s),[],'off: nobody is followed');
  Z.smartEdit(s,{on:true});r=Z.smartEdit(s,{remove:W});assert.equal(r.ok,true);assert.equal(s.on,false,'no wallet left: the rule goes off, or nothing would ever be bought');
  for(const bad of [null,{},{on:'yes'},{add:null},{add:{address:5}},{remove:V}])assert.equal(Z.smartEdit(s,bad).ok,false);
  for(let i=0;i<25;i++)Z.smartEdit(s,{add:{address:'1234567891234567891234567891234567'.replace(/^../,'AB'+'')+'CDEFGHJKLMNPQRSTUVWXYZabcde'[i]}});assert.equal(s.list.length,Z.MAX_TRADERS);
});
test('S2. a traders.json file still works: on at the first start; later the switch is what the owner left it at',()=>{
  const file=[{name:'A',address:W}];assert.deepEqual(Z.smartStart(undefined,file),{on:true,list:file});
  assert.deepEqual(Z.smartStart({on:false,list:[{name:'B',address:V}]},file),{on:false,list:[{name:'B',address:V},{name:'A',address:W}]});
  assert.deepEqual(Z.smartStart({on:true,list:'broken'},[]),{on:false,list:[]});
});
test('S3. the rule off: the AI is not told "0 smart wallets bought this", which reads as a bad sign',async()=>{
  let sent;const api=async(u,o)=>{sent=JSON.parse(o.body).messages[1].content;return {ok:true,json:async()=>({usage:{cost:0},choices:[{finish_reason:'stop',message:{content:'BUY'}}]})};};
  const ai={spent:0,limit:.5,day:aiDay(),pending:null,log:[]},q={mint:W,cap:1,buys:2,sells:1,change:1,volume:1};
  await ask(ai,'decision',{...q,smart:null},'k',()=>{},api);assert.doesNotMatch(sent,/smart/i);await ask(ai,'decision',{...q,smart:2},'k',()=>{},api);assert.match(sent,/"smartWalletBuys":2/);
  assert.equal(Z.smartCount({buyers:[W]},[]),null);assert.equal(Z.smartCount({buyers:[W]},[{name:'A',address:W}]),1);assert.equal(Z.smartCount(undefined,[{name:'A',address:W}]),0);
});
const pair=generateKeyPairSync('ed25519'),address=b58enc(pair.publicKey.export({format:'der',type:'spki'}).subarray(-32)),LINK='test-admin-key-0123456789abcdef'; // made up
test('S4. the real worker: only the signed-in owner can change it, it is saved, and a restart keeps it',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'gd-smart-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const start=async()=>{
    const child=spawn(process.execPath,['--import','data:text/javascript,globalThis.fetch=async()=>{throw Error("no network in this test")}','runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),
      env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_LOCK_FILE:join(dir,'w.lock'),GHOST_DATA_DIR:dir,PORT:'0',GHOST_FEED:'off',GHOST_RECORD:'off',TRADING_MODE:'paper',GHOST_ADMIN_KEY:LINK,OWNER_WALLET:address}});
    t.after(()=>child.kill('SIGKILL'));let out='';
    const port=await new Promise((ok,no)=>{const timer=setTimeout(()=>no(Error('no desk: '+out)),10000),read=d=>{out+=d;const m=out.match(/Hosted desk on port (\d+)/);if(m){clearTimeout(timer);ok(m[1]);}};child.stdout.on('data',read);child.stderr.on('data',read);});
    const post=(path,tok,body,h={})=>fetch('http://127.0.0.1:'+port+path,{method:'POST',headers:{...(tok?{authorization:'Bearer '+tok}:{}),...h},body:body&&JSON.stringify(body)});
    const c=await (await post('/auth/challenge')).json(),{token}=await (await post('/auth/login',null,{address,nonce:c.nonce,signature:b58enc(sign(null,Buffer.from(c.message),pair.privateKey))})).json();
    return {post,token,port,stop:()=>new Promise(r=>{child.on('exit',r);child.kill('SIGTERM');})};
  };
  let w=await start();const add={add:{name:'Alice',address:W}};
  assert.equal((await w.post('/smart',null,add)).status,403,'a stranger');assert.equal((await w.post('/smart',LINK,add)).status,403,'the shared link');
  assert.equal((await w.post('/smart',w.token,add,{origin:'https://other.example'})).status,403,'another site');
  const no=await w.post('/smart',w.token,{on:true});assert.equal(no.status,400);assert.match((await no.json()).say,/add a wallet/i);
  assert.equal((await w.post('/smart',w.token,add)).status,200);assert.equal((await w.post('/smart',w.token,{on:true})).status,200);
  const s=await (await w.post('/status',w.token)).json();assert.deepEqual(s.smart,{on:true,list:[{name:'Alice',address:W}],max:20});assert.equal(s.traders,1);
  assert.equal((await (await w.post('/status')).json()).smart,undefined,'a visitor sees nothing of it');
  assert.deepEqual((await (await w.post('/status',LINK)).json()).smart,{on:true,count:1,list:[],max:20},'the shared link sees how many, not who');
  assert.equal(JSON.parse(readFileSync(join(dir,'state.json'),'utf8')).smart.on,true);
  await w.stop();w=await start();assert.equal((await (await w.post('/status',w.token)).json()).smart.on,true,'still on after a restart');
});

test('S5. a real scan with the switch on: the coin a followed wallet bought is bought, another one is passed over and the next gets its turn',async()=>{
  const {createFeed}=await import('../feed.mjs'),{scanBoth}=await import('../engine.mjs'),{book}=await import('../strategy.mjs'),A='B'.repeat(44),B='C'.repeat(44);
  const run=async(on,wallet)=>{
    const f=createFeed(),now=Date.now();f.setSolUsd(100);let n=0;
    for(const [m,buys] of [[A,30],[B,20]]){f.addToken({mint:m});for(let i=0;i<buys;i++)f.ingest({sig:m[0]+n++,mint:m,wallet:i===3&&m===B?wallet:'1234567891234567891234567891234'+'ABCDEFGHJKLMNPQRSTUVWXYZabcdefgh'[i],side:'buy',sol:.5,tokens:.5/(1.1e-7*(1+i/500)),price:1.1e-7*(1+i/500),time:now-3000+i*50});}
    f.safetyOf=()=>({creatorSold:false,topShare:.1,buyers30:20});
    const s={on,list:[{name:'W',address:W}]},rule=Z.smartRule(Z.smartList(s),f.coins()),b=book(55),asked=[];b.seen=Object.fromEntries([A,B].map(m=>[m,{price:1e-5,at:now-5000}]));
    const answer=await scanBoth({b,feed:f,dex:[],feedUp:true,paperSafety:true,resting:rule.rest,approve:async q=>{const x=rule.mark(q);asked.push([q.mint,x.smart]);return true;}});return {answer,asked,pos:b.pos?.mint};
  };
  let r=await run(true,W);assert.deepEqual(r.asked,[[B,1]],r.answer);assert.equal(r.pos,B);
  r=await run(true,V);assert.deepEqual(r.asked,[]);assert.equal(r.pos,undefined);assert.match(r.answer,/no wallet you follow/);
  r=await run(false,W);assert.deepEqual(r.asked,[[A,null]],'off: the best coin first, and no wallet number for the AI');assert.equal(r.pos,A);
});
