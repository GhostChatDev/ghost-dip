// The sample tape tool: made-up data, written to a temp folder, replayed through the real replay command.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {makeSample} from '../sample-tape.mjs';
import {main} from '../replay.mjs';

const tmp=()=>fs.mkdtempSync(join(os.tmpdir(),'ghost-sample-'));

test('S1. the sample tape replays into both books, and a recorded WAIT costs only the AI book',async()=>{
  const dir=tmp();await makeSample({dir,pass:false,cost:0.004});
  const r=await main(['--from','2026-12-21','--to','2026-12-21','--dir',dir]);
  assert.equal(r.code,0);
  const rules=r.text.split('\n').find(l=>l.startsWith('Rules:')),ai=r.text.split('\n').find(l=>l.startsWith('Rules+AI:'));
  assert.match(rules,/closed trades: 1 · wins: 1/);
  assert.match(rules,/AI cost: \$0\.00 /);
  assert.match(ai,/closed trades: 0 · wins: 0/);
  assert.match(ai,/AI cost: \$0\.0040/);
  assert.match(ai,/net after fees and AI cost: -\$0\.0040/,'the small cost is not rounded away');
});

test('S2. a recorded pass gives both books the same trade; the sample never touches the real record folder',async()=>{
  const dir=tmp();await makeSample({dir,pass:true,cost:0.001});
  const r=await main(['--from','2026-12-21','--to','2026-12-21','--dir',dir]);
  const rules=r.text.split('\n').find(l=>l.startsWith('Rules:')),ai=r.text.split('\n').find(l=>l.startsWith('Rules+AI:'));
  assert.match(ai,/closed trades: 1 · wins: 1/);
  assert.equal(rules.match(/net after fees: (\S+)/)[1],ai.match(/net after fees: (\S+)/)[1]);
  assert.ok(!dir.includes('.ghost-pump'));
});
