import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

// A crash can leave worker.lock on the persistent disk. In hosted mode the server must still start after a restart.
test('HL1. hosted runner starts even when a stale worker.lock sits in the data folder',async t=>{
  const data=mkdtempSync(join(tmpdir(),'gd-data-'));
  writeFileSync(join(data,'worker.lock'),'1'); // left behind by a crashed worker
  const child=spawn(process.execPath,['runner.mjs','--desk'],{cwd:new URL('..',import.meta.url),
    // The test's own lock file: it never touches the lock of a real worker running on the same machine.
    env:{...process.env,GHOST_HOSTED:'on',GHOST_LOCK_FILE:join(data,'test-host.lock'),GHOST_DATA_DIR:data,PORT:'0',GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_AI:'off'}});
  t.after(()=>{child.kill('SIGKILL');rmSync(data,{recursive:true,force:true});});
  let out='';
  const ok=await new Promise(resolve=>{
    const done=v=>{clearTimeout(timer);resolve(v);};
    const timer=setTimeout(()=>done(false),8000);
    const read=d=>{out+=d;if(out.includes('Hosted desk on port'))done(true);};
    child.stdout.on('data',read);child.stderr.on('data',read);
    child.on('exit',()=>done(false));
  });
  assert.ok(ok,'hosted runner did not start: '+out);
  assert.ok(!out.includes('Cannot lock worker'));
});
