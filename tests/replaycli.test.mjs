// replay.mjs command: reads a recorded folder and a rules file, prints the report. Fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {createRecorder} from '../record.mjs';
import {main} from '../replay.mjs';

const tmp=()=>fs.mkdtempSync(join(os.tmpdir(),'ghost-cli-'));
const mint='A'.repeat(40)+'pump',T0=Date.UTC(2026,11,19,10,0,0);
function record(dir){
  let T=T0;const r=createRecorder({dir,now:()=>T});
  r.record('sol',100);r.record('token',{mint,curve:null,creator:null});
  for(let i=0;i<24;i++){
    T=T0+i*1000;const price=i<20?1e-7*(1+0.004*i):4e-7;
    r.record('trade',{sig:'sig'+i+'x'.repeat(40),mint,wallet:'W'.repeat(43)+'ABCDEFGHJKLMNPQRSTUV'[i%20],side:'buy',sol:1,tokens:1/price,price,time:T});
    T+=500;r.record('tick',{rows:[],feedUp:true});
  }
  r.maintain();
}

test('C1. replay.mjs runs from the command line over a recorded folder and prints the report',()=>{
  const dir=tmp();record(dir);
  const rules=join(tmp(),'rules.json');fs.writeFileSync(rules,JSON.stringify({today:{},early:{exitCap:10500}}));
  const out=execFileSync('node',['replay.mjs','--from','2026-12-19','--to','2026-12-19','--rules',rules,'--dir',dir],{encoding:'utf8'});
  assert.match(out,/1 day\(s\), 1 coin\(s\)/);
  assert.match(out,/Rule set "today": closed trades: 1/);
  assert.match(out,/Rule set "early": closed trades: 1/);
  assert.match(out,/cannot show how our own trades would have moved the price/i);
});

test('C2. bad input gives a clear message and a non-zero exit, never a crash or a guess',async()=>{
  const dir=tmp();
  assert.equal((await main([],{dir})).code,2);
  assert.equal((await main(['--from','2026-12-20','--to','2026-12-19'],{dir})).code,2);
  const none=await main(['--from','2026-12-19','--to','2026-12-19'],{dir});
  assert.equal(none.code,1);assert.match(none.text,/No recorded events/);
  const bad=join(tmp(),'bad.json');fs.writeFileSync(bad,'{"stakee":1}');
  const r=await main(['--from','2026-12-19','--to','2026-12-19','--rules',bad],{dir});
  assert.equal(r.code,2);assert.match(r.text,/stakee/);
  const p=spawnSync('node',['replay.mjs','--from','x','--to','y'],{encoding:'utf8'});
  assert.equal(p.status,2);
});

test('C3. replay never writes: the record folder has the same files before and after',async()=>{
  const dir=tmp();record(dir);const before=fs.readdirSync(dir).join();
  await main(['--from','2026-12-19','--to','2026-12-19'],{dir});
  assert.equal(fs.readdirSync(dir).join(),before);
});
