import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync,sign} from 'node:crypto';
import {b58enc} from '../auth.mjs';

// Finding 3: a restart on the hosted site with a real position open must come back, in real mode, with the position shown.
test('hosted runner restarts with a saved real position: desk up, real mode, not running',async t=>{
  const data=mkdtempSync(join(tmpdir(),'gd-real-'));
  const pair=generateKeyPairSync('ed25519'),address=b58enc(pair.publicKey.export({format:'der',type:'spki'}).subarray(-32));
  const b={cash:0,daily:0,log:[],pos:{mint:'M'.repeat(44),qty:1000,price:0.00001,cost:0.005},pending:null};
  writeFileSync(join(data,'state.json'),JSON.stringify({paper:{cash:55,daily:0,log:[],pos:null,pending:null},live:b,ai:{spent:0,pending:null,log:[]}}));
  const child=spawn(process.execPath,['runner.mjs','--desk'],{cwd:new URL('..',import.meta.url),
    env:{...process.env,GHOST_HOSTED:'on',GHOST_LOCK_FILE:join(data,'test.lock'),GHOST_DATA_DIR:data,PORT:'0',GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_AI:'off',
      TRADING_MODE:'live',OWNER_WALLET:address,PUMPPORTAL_API_KEY:'x',WALLET_ADDRESS:'A'.repeat(44),SOLANA_RPC_URL:'http://127.0.0.1:9'}});
  t.after(()=>{child.kill('SIGKILL');rmSync(data,{recursive:true,force:true});});
  let out='';
  const ok=await new Promise(resolve=>{
    const done=v=>{clearTimeout(timer);resolve(v);};
    const timer=setTimeout(()=>done(false),8000);
    const read=d=>{out+=d;if(out.includes('Hosted desk on port'))done(true);};
    child.stdout.on('data',read);child.stderr.on('data',read);
    child.on('exit',()=>done(false));
  });
  assert.ok(ok,'hosted runner did not start with a real position: '+out);
  assert.ok(!out.includes('Reconcile real wallet'),'no reconcile crash');
  assert.match(out,/Real mode is on/);
  const port=Number(out.match(/Hosted desk on port (\d+)/)?.[1]);
  // The real book is shown to the owner wallet only, so the test signs in first.
  const base='http://127.0.0.1:'+port,c=await (await fetch(base+'/auth/challenge',{method:'POST'})).json();
  const {token}=await (await fetch(base+'/auth/login',{method:'POST',body:JSON.stringify({address,nonce:c.nonce,signature:b58enc(sign(null,Buffer.from(c.message),pair.privateKey))})})).json();
  const s=await (await fetch(base+'/status',{method:'POST',headers:{authorization:'Bearer '+token}})).json();
  assert.equal(s.mode,'live','the desk shows the real book, not paper');
  assert.equal(s.position.mint,'M'.repeat(44));
  assert.equal(s.running,false,'nothing is sent until the owner presses Start');
});
