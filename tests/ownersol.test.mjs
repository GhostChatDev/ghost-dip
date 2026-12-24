// Signed in with the owner wallet, the Desk shows how much SOL that wallet holds. It only reads the public chain: nothing is signed or sent.
// On the private link the Desk says what is wrong with OWNER_WALLET, without showing the value. A visitor gets neither.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import * as auth from '../auth.mjs';
import {desk,report} from '../desk.mjs';
import {deskPage} from '../deskpage.mjs';
import {book} from '../strategy.mjs';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const {b58enc,createAuth}=auth;
const pair=generateKeyPairSync('ed25519'),A=b58enc(pair.publicKey.export({format:'der',type:'spki'}).subarray(-32)),LINK='test-admin-key-0123456789abcdef';
const load=()=>import('../ownersol.mjs'),settle=()=>new Promise(r=>setTimeout(r,5)),reply=o=>({ok:true,json:async()=>o});

test('B1. the balance is one read-only question about the public address, and many looks do not ask more often',async()=>{
  const {ownerSol}=await load(),asked=[];let now=1e12;
  const read=ownerSol(A,{now:()=>now,api:async(url,o)=>{asked.push(JSON.parse(o.body));return reply({result:{value:1234567890}});}});
  assert.equal(asked.length,0,'nothing is asked before the owner looks');
  assert.equal(read(),null);await settle();assert.equal(read(),1.23456789);
  for(let i=0;i<20;i++)read();await settle();assert.equal(asked.length,1);
  assert.equal(asked[0].method,'getBalance');assert.equal(asked[0].params[0],A);
  now+=60000;read();await settle();assert.equal(asked.length,2);
});
test('B2. a node that fails or answers nonsense never becomes a number, and an old number is not kept for long',async()=>{
  const {ownerSol}=await load();let now=1e12,answer=()=>reply({result:{value:5e9}});
  const read=ownerSol(A,{now:()=>now,api:async()=>answer()});read();await settle();assert.equal(read(),5);
  answer=()=>{throw Error('down');};now+=60000;read();await settle();assert.equal(read(),5,'one missed read keeps the last one');
  now+=600000;read();await settle();assert.equal(read(),false,'the owner is told that the read failed');
  for(const v of [-1,1.5,'5',null,undefined]){answer=()=>reply({result:{value:v}});now+=60000;read();await settle();assert.equal(read(),false,String(v));}
  answer=()=>reply({result:{value:7e9}});now+=60000;read();await settle();assert.equal(read(),7,'it comes back by itself');
  const none=ownerSol('',{api:async()=>assert.fail('no address, no question')});assert.equal(none(),null);
});
test('B3. what is wrong with the setting is said in plain words, and the value itself is never in it',()=>{
  assert.equal(auth.ownerProblem(A),null);
  for(const [v,re] of [['',/empty or not saved/],['0x'+'ab'.repeat(20),/Ethereum/],[A.slice(0,4)+'...'+A.slice(-4),/shortened/],['OWNER_WALLET='+A,/only the address/],
    ['K'.repeat(88),/88 characters.*private key.*delete it/],['one two three four five six seven eight nine ten eleven twelve',/recovery phrase.*delete it/],[A.slice(0,20),/20 characters.*32 to 44/],
    ['0x'+'ab'.repeat(32),/private key.*delete it/],['OWNER_WALLET='+'K'.repeat(88),/private key.*delete it/],['PHRASE=one two three four five six seven eight nine ten eleven twelve',/recovery phrase.*delete it/],
    [Buffer.alloc(32,7).toString('base64'),/private key.*delete it/],['my wallet',/^(?!.*(too many|private key)).*9 characters/],['ghost.sol',/^(?!.*shortened).*9 characters/],[A+'.',/^(?!.*shortened).*characters/]]){
    const why=auth.ownerProblem(v);assert.match(why,re);for(const secret of [A,'K'.repeat(12),'ab'.repeat(6),'one two',...(v&&!v.startsWith('OWNER')?[v]:[])])assert.ok(!why.includes(secret),why);
  }
});
const open=async(t,opts={})=>{
  const a=createAuth({owner:A}),d=await desk(0,()=>({...report(book(55),[]),running:true,message:'x',at:Date.now(),ai:0,bot:null}),()=>{},{hosted:true,adminKey:LINK,auth:a,mySol:()=>1.5,ownerWhy:'the reason',ownerShort:'Abcd…wxyz',...opts});
  t.after(()=>d.server.close());const c=a.challenge(),token=a.login({address:A,nonce:c.nonce,signature:b58enc(sign(null,Buffer.from(c.message),pair.privateKey))});
  return {token,status:async tok=>(await fetch('http://127.0.0.1:'+d.server.address().port+'/status',{method:'POST',headers:tok?{authorization:'Bearer '+tok}:{}})).json()};
};
test('B4. only the wallet session gets the balance; the private link gets the reason; a visitor gets neither',async t=>{
  const {token,status}=await open(t),mine=await status(token),link=await status(LINK),no=await status();
  assert.equal(mine.mySol,1.5);assert.ok(!('mySol' in link));assert.equal(link.ownerWhy,'the reason');
  assert.equal(link.ownerShort,'Abcd…wxyz');assert.ok(!('mySol' in no)&&!('ownerWhy' in no)&&!('ownerShort' in no));
});
const page=()=>{
  const els=new Map(),node=()=>({style:{setProperty(){}},dataset:{},children:[],className:'',hidden:false,textContent:'',classList:{toggle(){}},append(){},appendChild(){},replaceChildren(){},setAttribute(){},animate(){}});
  const document={body:node(),getElementById:id=>{if(!els.has(id))els.set(id,node());return els.get(id);},createElement:node,createElementNS:node,createTextNode:node};
  const code=deskPage.slice(deskPage.lastIndexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  const {draw}=new Function('document','fetch','location','setInterval',code+';return {draw};')(document,async()=>({ok:false}),{hash:''},()=>0);
  return {el:id=>document.getElementById(id),draw:x=>draw({...report(book(55),[]),running:true,message:'x',at:Date.now(),ai:0,bot:null,botWallet:null,botBooks:null,viewer:'owner',...x})};
};
test('B5. the page shows the balance beside the sign-in, says it is real, and wipes it when the login ends',()=>{
  const p=page(),line=()=>p.el('mywallet');
  p.draw({mySol:1.23456});assert.equal(line().hidden,false);assert.match(line().textContent,/1\.2346 SOL/);assert.match(line().textContent,/real/);
  assert.match(p.el('cash').textContent,/\$55/,'the paper balance stays what it was');
  p.draw({mySol:0});assert.match(line().textContent,/ 0 SOL/);p.draw({mySol:0.00002});assert.match(line().textContent,/under 0\.0001 SOL/);
  p.draw({mySol:null});assert.doesNotMatch(line().textContent,/\d/);assert.match(line().textContent,/chain/);
  p.draw({mySol:1.23456});p.draw({viewer:'public',wc:null});assert.equal(line().hidden,true);assert.doesNotMatch(line().textContent,/1\.23/);
  p.draw({ownerWhy:'OWNER_WALLET is empty'});assert.equal(line().hidden,false);assert.match(line().textContent,/OWNER_WALLET is empty/);
  p.draw({ownerWhy:null});assert.equal(line().hidden,true);
  p.draw({mySol:false});assert.match(line().textContent,/could not be read/);assert.doesNotMatch(line().textContent,/\d/);
  p.draw({ownerWhy:null,ownerShort:'Abcd…wxyz'});assert.equal(line().hidden,false);assert.match(line().textContent,/Only the wallet Abcd…wxyz can press Start/);
});
test('B6. the real worker tells the private link and its own log why no wallet can sign in, and never the value',async t=>{
  await Promise.all([[undefined,/empty or not saved/],['0x'+'ab'.repeat(20),/Ethereum/],[A,null]].map(async([v,re])=>{
    const dir=mkdtempSync(join(tmpdir(),'gd-sol-'));
    const child=spawn(process.execPath,['--import','data:text/javascript,globalThis.fetch=async()=>{throw Error("no network in this test")}','runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_LOCK_FILE:join(dir,'test.lock'),GHOST_DATA_DIR:dir,PORT:'0',
      GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_AI:'off',TRADING_MODE:'paper',GHOST_ADMIN_KEY:LINK,...(v?{OWNER_WALLET:v}:{})}});
    t.after(()=>{child.kill('SIGKILL');rmSync(dir,{recursive:true,force:true});});let out='';
    const port=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('no desk: '+out)),10000);
      child.stdout.on('data',d=>{out+=d;const m=out.match(/Hosted desk on port (\d+)/);if(m){clearTimeout(timer);resolve(m[1]);}});child.on('exit',()=>reject(Error('ended: '+out)));});
    const text=await (await fetch('http://127.0.0.1:'+port+'/status',{method:'POST',headers:{authorization:'Bearer '+LINK}})).text(),why=JSON.parse(text).ownerWhy;
    if(re){assert.match(why,re);assert.match(out,re);}else{assert.equal(why,null);assert.doesNotMatch(out,/No wallet can sign in/);assert.equal(JSON.parse(text).ownerShort,A.slice(0,4)+'…'+A.slice(-4));assert.doesNotMatch(out,/start or stop/);}
    if(re)assert.equal(JSON.parse(text).ownerShort,null);if(v)assert.ok(!text.includes(v)&&!out.includes(v));
  }));
});
test('B7. SOL that was just sent shows soon: a new read every 15 seconds, of what the network has confirmed, with the time of the read',async()=>{
  const {ownerSol}=await load(),asked=[];let now=1e12,value=9e5,down=false;
  const read=ownerSol(A,{now:()=>now,api:async(url,o)=>{asked.push(JSON.parse(o.body));if(down)throw Error('down');return reply({result:{value}});}});
  assert.equal(read.at(),null);read();await settle();assert.equal(read(),0.0009);assert.equal(read.at(),1e12);assert.equal(asked[0].params[1].commitment,'confirmed');
  value=5e8;now+=14999;read();await settle();assert.equal(asked.length,1,'not more often than every 15 seconds');
  now+=1;read();await settle();assert.equal(read(),0.5);assert.equal(read.at(),1e12+15000);
  down=true;now+=15000;read();await settle();assert.equal(read(),0.5);assert.equal(read.at(),1e12+15000,'a failed read does not make an old number look new');
});
test('B8. the page says when the balance was checked; only the wallet session gets the time',async t=>{
  const at=Date.now()-5000,{token,status}=await open(t,{mySol:Object.assign(()=>1.5,{at:()=>at})});
  assert.equal((await status(token)).mySolAt,at);assert.ok(!('mySolAt' in await status(LINK))&&!('mySolAt' in await status()));
  const p=page();p.draw({mySol:0.0009,mySolAt:at});assert.ok(p.el('mywallet').textContent.includes('0.0009 SOL · checked '+new Date(at).toLocaleTimeString()),p.el('mywallet').textContent);
  p.draw({mySol:false,mySolAt:at});assert.doesNotMatch(p.el('mywallet').textContent,/checked/);
});
