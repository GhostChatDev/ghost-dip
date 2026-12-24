// OWNER_WALLET pasted into Render with a space, an empty line or quote marks around it still opens the desk for that wallet, and for no other.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync,sign} from 'node:crypto';
import * as auth from '../auth.mjs';
const {b58enc,createAuth}=auth;
const wallet=()=>{const p=generateKeyPairSync('ed25519');return {key:p.privateKey,address:b58enc(p.publicKey.export({format:'der',type:'spki'}).subarray(-32))};};
const me=wallet(),other=wallet(),A=me.address;

test('O1. spaces, line ends, quote marks and invisible characters around the address are taken off; nothing else is changed',()=>{
  for(const v of [A,' '+A,A+' ',A+'\n','\r\n\t'+A+'\r\n','"'+A+'"',"'"+A+"'",'`'+A+'`','\u201c'+A+'\u201d','\u2018'+A+'\u2019',' " '+A+' " \n','\u00a0'+A,'\u200b'+A+'\ufeff'])
    assert.equal(auth.ownerAddress(v),A,JSON.stringify(v));
  for(const v of [undefined,null,'','  ','""',' "\n" '])assert.equal(auth.ownerAddress(v),'',JSON.stringify(v));
});
test('O2. what is no single address stays refused: it is never guessed',()=>{
  for(const v of ['OWNER_WALLET='+A,A.slice(0,4)+'...'+A.slice(-4),A.slice(0,20)+' '+A.slice(20),A+' '+other.address,A+','+other.address,'0x'+'ab'.repeat(20),A.slice(3),'my wallet '+A])
    assert.equal(createAuth({owner:auth.ownerAddress(v)}).hasOwner,false,v);
});

// The real worker, as on Render, on paper. No key of any service is given to it.
const worker=async(t,owner)=>{
  const dir=mkdtempSync(join(tmpdir(),'gd-owner-'));
  const child=spawn(process.execPath,['--import','data:text/javascript,globalThis.fetch=async()=>{throw Error("no network in this test")}','runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_LOCK_FILE:join(dir,'test.lock'),
    GHOST_DATA_DIR:dir,PORT:'0',GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_AI:'off',TRADING_MODE:'paper',SOLANA_RPC_URL:'http://127.0.0.1:9',OWNER_WALLET:owner}});
  t.after(()=>{child.kill('SIGKILL');rmSync(dir,{recursive:true,force:true});});
  let out='';
  const port=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('no desk: '+out)),10000);
    const read=d=>{out+=d;const m=out.match(/Hosted desk on port (\d+)/);if(m){clearTimeout(timer);resolve(m[1]);}};
    child.stdout.on('data',read);child.stderr.on('data',read);child.on('exit',()=>reject(Error('ended: '+out)));
  });
  const post=(path,body,token)=>fetch('http://127.0.0.1:'+port+path,{method:'POST',headers:token?{authorization:'Bearer '+token}:{},body:body&&JSON.stringify(body)});
  const signIn=async w=>{const c=await (await post('/auth/challenge')).json();return post('/auth/login',{address:w.address,nonce:c.nonce,signature:b58enc(sign(null,Buffer.from(c.message),w.key))});};
  return {post,signIn};
};
test('O3. the real worker: the owner signs in although the setting has a space, a line end and quote marks around the address',async t=>{
  await Promise.all([' '+A+'\n','"'+A+'"'].map(async v=>{
    const {post,signIn}=await worker(t,v),r=await signIn(me);
    assert.equal(r.status,200,JSON.stringify(v));
    const s=await (await post('/status',null,(await r.json()).token)).json();
    assert.equal(s.viewer,'owner');assert.equal(s.mode,'paper');assert.equal(s.usdc.owner,true);
    const no=await signIn(other);assert.equal(no.status,403);assert.deepEqual(await no.json(),{ownerSet:true});
  }));
});
test('O4. the real worker: only spaces and quote marks is the same as not set',async t=>{
  const {signIn}=await worker(t,' "" '),r=await signIn(me);
  assert.equal(r.status,403);assert.deepEqual(await r.json(),{ownerSet:false});
});
