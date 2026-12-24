// Only the owner's wallet starts trading, on paper too. The private link still shows the paper desk and can still press Stop.
// Until a usable owner address is set, the private link keeps Start: otherwise nobody could start the desk.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync,sign} from 'node:crypto';
import {b58enc} from '../auth.mjs';
import {canStart} from '../botmode.mjs';
const LINK='test-admin-key-0123456789abcdef'; // made-up test key
const pair=generateKeyPairSync('ed25519'),address=b58enc(pair.publicKey.export({format:'der',type:'spki'}).subarray(-32));

test('W1. canStart: with an owner wallet set, only that wallet starts the paper bot',()=>{
  assert.equal(canStart({bot:false,owner:true,walletOnly:true}).ok,true);
  for(const owner of [false,undefined,'true',1]){const m=canStart({bot:false,owner,walletOnly:true});assert.equal(m.ok,false);assert.match(m.say,/owner wallet/);}
  assert.match(canStart({bot:true,owner:false,walletOnly:true}).say,/real USDC/);
});

const worker=async(t,env)=>{
  const dir=mkdtempSync(join(tmpdir(),'gd-only-'));
  const child=spawn(process.execPath,['--import','data:text/javascript,globalThis.fetch=async()=>{throw Error("no network in this test")}','runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_LOCK_FILE:join(dir,'test.lock'),
    GHOST_DATA_DIR:dir,PORT:'0',GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_AI:'off',TRADING_MODE:'paper',SOLANA_RPC_URL:'http://127.0.0.1:9',GHOST_ADMIN_KEY:LINK,...env}});
  t.after(()=>{child.kill('SIGKILL');rmSync(dir,{recursive:true,force:true});});
  let out='';
  const port=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('no desk: '+out)),10000);
    const read=d=>{out+=d;const m=out.match(/Hosted desk on port (\d+)/);if(m){clearTimeout(timer);resolve(m[1]);}};
    child.stdout.on('data',read);child.stderr.on('data',read);child.on('exit',()=>reject(Error('ended: '+out)));
  });
  const post=(path,token,body)=>fetch('http://127.0.0.1:'+port+path,{method:'POST',headers:token?{authorization:'Bearer '+token}:{},body:body&&JSON.stringify(body)});
  const press=async(cmd,token)=>(await post('/'+cmd,token)).json();
  const signIn=async()=>{const c=await (await post('/auth/challenge')).json();return (await (await post('/auth/login',null,{address,nonce:c.nonce,signature:b58enc(sign(null,Buffer.from(c.message),pair.privateKey))})).json()).token;};
  return {post,press,signIn};
};
test('W2. the real worker with an owner wallet: the private link cannot start, the wallet can, and the link can still stop',async t=>{
  const {post,press,signIn}=await worker(t,{OWNER_WALLET:address});
  assert.equal((await post('/start')).status,403,'a stranger');
  const no=await press('start',LINK);assert.equal(no.running,false);assert.match(no.message,/owner wallet/);assert.equal(no.cash,100,'the link still shows the paper desk');
  const mine=await signIn(),yes=await press('start',mine);assert.equal(yes.running,true);assert.equal(yes.mode,'paper');
  assert.equal((await press('stop',LINK)).running,false);
  assert.equal((await press('start',LINK)).running,false,'the link cannot start it again');
});
test('W3. the real worker without a usable owner address: the private link keeps Start, so nobody is locked out',async t=>{
  await Promise.all([{},{OWNER_WALLET:'not an address'}].map(async env=>{
    const {press}=await worker(t,env);assert.equal((await press('start',LINK)).running,true);assert.equal((await press('stop',LINK)).running,false);
  }));
});
