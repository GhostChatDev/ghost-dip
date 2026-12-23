// Fix B and C at the real startup (the runner as Render starts it): GHOST_AI=on with no key still makes the gate strict,
// and the reason shows on the card. The daily limit follows the server even when an old limit was saved.
// No AI is called: the key is missing on purpose.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {aiStartLimit} from '../roles.mjs';
import {strictAi} from '../strategy.mjs';

const ADMIN='test-admin-key-0123456789abcdef'; // made-up test key: the hosted desk answers only with a login
// D. the real startup: hosted, GHOST_AI=on, no key.
test('D. at startup, hosted + GHOST_AI=on + no key: strict gate, and the card says why',async t=>{
  const data=mkdtempSync(join(tmpdir(),'gd-ai-'));
  const child=spawn(process.execPath,['runner.mjs','--desk'],{cwd:new URL('..',import.meta.url),
    env:{...process.env,GHOST_HOSTED:'on',GHOST_AI:'on',OPENROUTER_API_KEY:'',GHOST_ADMIN_KEY:ADMIN,GHOST_LOCK_FILE:join(data,'test-ai.lock'),GHOST_DATA_DIR:data,PORT:'0',GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_AUTOSTART:'off'}});
  t.after(()=>{child.kill('SIGKILL');rmSync(data,{recursive:true,force:true});});
  let out='';
  const port=await new Promise(resolve=>{
    const timer=setTimeout(()=>resolve(null),10000);
    const read=d=>{out+=d;const m=out.match(/Hosted desk on port (\d+)/);if(m){clearTimeout(timer);resolve(m[1]);}};
    child.stdout.on('data',read);child.stderr.on('data',read);
    child.on('exit',()=>{clearTimeout(timer);resolve(null);});
  });
  assert.ok(port,'the hosted desk starts ('+out.slice(-200)+')');
  const s=await (await fetch(`http://127.0.0.1:${port}/status`,{method:'POST',headers:{authorization:'Bearer '+ADMIN}})).json();
  assert.equal(s.aiWhy,'AI is off: no key on the server','the card says why');
  assert.equal(s.aiOn,false);
});

// E. Fix C: an old saved limit gives way to AI_DAILY_USD on every start.
test('E. the daily limit follows AI_DAILY_USD over an old saved limit',()=>{
  const ai={limit:9.9};
  assert.equal(aiStartLimit(ai,{AI_DAILY_USD:'0.75'}),0.75);
  assert.equal(ai.limit,0.75);
  assert.equal(aiStartLimit({limit:9.9},{}),0.5,'the default is $0.50');
  assert.equal(strictAi({GHOST_HOSTED:'on',GHOST_AI:'on'},false),true,'strict even when paid is false');
});
