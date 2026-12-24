// The owner sees whether the Desk has an AI key and whether it stays after a restart. The key itself is never sent, saved or logged.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,readdirSync,readFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync,sign} from 'node:crypto';
import {b58enc} from '../auth.mjs';
import {deskPage} from '../deskpage.mjs';
import {aiKeyOf} from '../setup.mjs';
import {report} from '../desk.mjs';
import {book,keyProof} from '../strategy.mjs';
const LINK='test-admin-key-0123456789abcdef',KEY='made-up-ai-key-for-tests-0123456789'; // made up
const pair=generateKeyPairSync('ed25519'),address=b58enc(pair.publicKey.export({format:'der',type:'spki'}).subarray(-32));
const worker=async(t,env={})=>{
  const dir=mkdtempSync(join(tmpdir(),'gd-aikey-'));
  const child=spawn(process.execPath,['--import','data:text/javascript,globalThis.fetch=async()=>{throw Error("no network in this test")}','runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),
    env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_LOCK_FILE:join(tmpdir(),'gd-aikey-'+process.pid+'-'+Math.random()+'.lock'),GHOST_DATA_DIR:dir,PORT:'0',GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_AI:'on',TRADING_MODE:'paper',GHOST_ADMIN_KEY:LINK,OWNER_WALLET:address,...env}});
  t.after(()=>{child.kill('SIGKILL');rmSync(dir,{recursive:true,force:true});});let out='';
  const port=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('no desk: '+out)),10000),read=d=>{out+=d;const m=out.match(/Hosted desk on port (\d+)/);if(m){clearTimeout(timer);resolve(m[1]);}};
    child.stdout.on('data',read);child.stderr.on('data',read);child.on('exit',()=>reject(Error('ended: '+out)));});
  const post=(path,token,body)=>fetch('http://127.0.0.1:'+port+path,{method:'POST',headers:token?{authorization:'Bearer '+token}:{},body:body&&JSON.stringify(body)});
  const c=await (await post('/auth/challenge')).json(),{token}=await (await post('/auth/login',null,{address,nonce:c.nonce,signature:b58enc(sign(null,Buffer.from(c.message),pair.privateKey))})).json();
  return {post,token,dir,out:()=>out,status:async tok=>(await post('/status',tok)).json()};
};
test('K1. the real worker: no key, then the owner adds one; only the owner is told, and the key is nowhere to be read',async t=>{
  const w=await worker(t);assert.equal((await w.status(w.token)).aiKeyFrom,null);
  assert.equal((await w.post('/aikey',w.token,{key:KEY})).status,200);
  const text=await (await w.post('/status',w.token)).text();assert.equal(JSON.parse(text).aiKeyFrom,'desk');assert.ok(!text.includes(KEY));
  assert.ok(!('aiKeyFrom' in await w.status(LINK))&&!('aiKeyFrom' in await w.status()));
  for(const f of readdirSync(w.dir,{recursive:true}))if(statSync(join(w.dir,f)).isFile())assert.ok(!readFileSync(join(w.dir,f),'utf8').includes(KEY),f);
  assert.ok(!w.out().includes(KEY));
});
test('K2. a key saved on the server is named as such',async t=>{const w=await worker(t,{OPENROUTER_API_KEY:KEY});const s=await w.status(w.token);assert.equal(s.aiKeyFrom,'server');assert.ok(!JSON.stringify(s).includes(KEY));});
test('K4. the key in Render is cleaned like the other settings: spaces, quotes, a line end or its own name around it',async t=>{
  for(const raw of ['  '+KEY+' \n','"'+KEY+'"','\u201c'+KEY+'\u201d','OPENROUTER_API_KEY='+KEY,'Bearer '+KEY,KEY+'\u200b','Bearer "'+KEY+'"','OPENROUTER_API_KEY="Bearer '+KEY+'"'])assert.deepEqual(aiKeyOf(raw),{key:KEY,broken:false},JSON.stringify(raw));
  for(const raw of ['',undefined,'  ','""'])assert.deepEqual(aiKeyOf(raw),{key:'',broken:false});for(const raw of ['two words here','schl\u00fcssel-0123456789-0123456789'])assert.deepEqual(aiKeyOf(raw),{key:'',broken:true});
  const r=readFileSync(join(import.meta.dirname,'../runner.mjs'),'utf8');assert.equal(r.match(/env\.OPENROUTER_API_KEY/g).length,1,'read and cleaned in one place');
  const w=await worker(t,{OPENROUTER_API_KEY:' "'+KEY+'" '});assert.equal((await w.status(w.token)).aiKeyFrom,'server');
  const b=await worker(t,{OPENROUTER_API_KEY:'two words'});const s=await b.status(b.token);assert.equal(s.aiKeyFrom,null);assert.match(s.setup.find(x=>x.id==='ai').say,/cannot be a key/);assert.match(s.aiWhy,/saved in Render cannot be a key/);assert.doesNotMatch(s.plain,/no key on the server/,'the box at the top does not say that nothing is saved');assert.equal(s.aiKeySaved,'broken');assert.ok(!JSON.stringify(s).includes('two words'));
});
test('K5. a key in Render and one typed on the page: the card never says that the key is lost',async t=>{
  const w=await worker(t,{OPENROUTER_API_KEY:KEY}),ai=async()=>(await w.status(w.token)).setup.find(x=>x.id==='ai');
  assert.equal((await w.post('/aikey',w.token,{key:KEY})).status,200);assert.equal((await w.status(w.token)).aiKeyFrom,'server','the same key: it is simply saved');assert.equal((await ai()).now,'done');
  assert.equal((await w.post('/aikey',w.token,{key:KEY+'-other'})).status,200);const s=await w.status(w.token);assert.equal(s.aiKeyFrom,'desk');assert.equal(s.aiKeySaved,true);assert.ok(!('aiKeySaved' in await w.status()),'strangers are not told');assert.equal((await ai()).now,'done');assert.doesNotMatch((await ai()).say,/lost/);assert.match((await ai()).say,/after a restart.*Render/i);assert.ok(!JSON.stringify(s).includes(KEY));
});
test('K6. a key typed with quotes, spaces or "Bearer" around it is taken as the key; one with a space inside is not',async t=>{
  const w=await worker(t,{OPENROUTER_API_KEY:KEY});
  for(const raw of ['"'+KEY+'"',' Bearer '+KEY+' ','OPENROUTER_API_KEY='+KEY]){assert.equal((await w.post('/aikey',w.token,{key:raw})).status,200,'accepted');assert.equal((await w.status(w.token)).aiKeyFrom,'server','the same key as the saved one');}
  for(const raw of ['two words that are no key at all','"short"','',KEY+' '+KEY])assert.equal((await w.post('/aikey',w.token,{key:raw})).status,400,JSON.stringify(raw.length));
});
test('K7. "works" is only said after an answer, and no longer after a refusal',()=>{
  const ai=(status,off=!!status)=>({off,wait:status?{status}:null});
  const yes={key:KEY,ok:true};
  assert.deepEqual(keyProof(null,KEY,ai(),true,true),yes);assert.equal(keyProof(yes,'x',ai(),false,true),yes,'no question in this scan');assert.equal(keyProof(null,KEY,ai(),false,true),null);
  for(const s of [401,402,403])for(const answered of [true,false])assert.deepEqual(keyProof(yes,KEY,ai(s),answered,true),{key:KEY,no:s},s+' also when an earlier question of the same scan was answered');
  for(const s of [429,500])assert.equal(keyProof(yes,KEY,ai(s),false,true),yes,'busy says nothing about the key');
  const no={key:KEY,no:401};assert.equal(keyProof(no,KEY,ai(),false,true),no,'the refusal is not forgotten when the rest is over');assert.deepEqual(keyProof(no,KEY,ai(),true,true),yes);
  assert.equal(keyProof(yes,KEY,ai(0,true),true,false),null,'on your own machine a failed call does not say why');
  assert.match(readFileSync(join(import.meta.dirname,'../runner.mjs'),'utf8'),/finally \{[^\n]*proof=keyProof\(proof,askedKey,state\.ai,state\.ai\.log\.length>aiRows,strictAi\(env,paid\)\)/);
});
test('K3. the page says it in words, and wipes it when the login ends',()=>{
  const els=new Map(),node=()=>({style:{setProperty(){}},dataset:{},children:[],className:'',hidden:false,textContent:'',classList:{toggle(){}},append(){},appendChild(){},replaceChildren(){},setAttribute(){},animate(){}});
  const document={body:node(),getElementById:id=>{if(!els.has(id))els.set(id,node());return els.get(id);},createElement:node,createElementNS:node,createTextNode:node};
  const {draw}=new Function('document','fetch','location','setInterval',deskPage.slice(deskPage.lastIndexOf('<script>')+8,deskPage.lastIndexOf('</script>'))+';return {draw};')(document,async()=>({ok:false}),{hash:''},()=>0);
  const show=x=>{draw({...report(book(55),[]),running:true,message:'x',at:Date.now(),ai:0,bot:null,botWallet:null,botBooks:null,viewer:'owner',...x});return document.getElementById('aikeynote');};
  assert.match(show({aiKeyFrom:'desk'}).textContent,/key is added.*until the server restarts.*OPENROUTER_API_KEY/);
  assert.match(show({aiKeyFrom:'desk',setup:[{id:'ai',now:'todo',name:'AI key',say:'x'}]}).textContent,/does not work.*Set-up/,'a refused key is not called good');
  assert.match(show({aiKeyFrom:'desk',setup:[{id:'ai',now:'todo',name:'AI key',say:'x',tag:'IN USE'}]}).textContent,/key is added/);
  assert.match(show({aiKeyFrom:'server'}).textContent,/saved on the server/);
  assert.match(show({aiKeyFrom:'desk',aiKeySaved:true}).textContent,/typed.*used now.*restart.*Render/i);
  assert.match(show({aiKeyFrom:null,aiKeySaved:'broken'}).textContent,/saved in Render cannot be a key.*Copy it again/);
  assert.match(show({aiKeyFrom:null}).textContent,/No AI key/);assert.equal(show({aiKeyFrom:null}).hidden,false);
  assert.equal(show({}).hidden,true,'the private link does not get it');
  show({aiKeyFrom:'desk'});draw({viewer:'public',wc:null});assert.equal(document.getElementById('aikeynote').hidden,true);assert.equal(document.getElementById('aikeynote').textContent,'');
});
