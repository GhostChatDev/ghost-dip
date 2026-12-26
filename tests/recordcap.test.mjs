// The saved market data stays under its limit (450 MB), so the 1 GB disk of the hosted desk cannot fill up: a full disk stops the bot.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRecorder,readEvents,recLine,DEFAULT_CAP,KEEP} from '../record.mjs';
const DAY=864e5,T0=Date.UTC(2026,11,20,12),pad='x'.repeat(900);
const box=t=>{const dir=fs.mkdtempSync(join(tmpdir(),'gd-cap-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return {dir,size:()=>fs.readdirSync(dir).reduce((a,f)=>a+fs.statSync(join(dir,f)).size,0)};};
test('D1. the limit is 450 MB, of which the newest 20 MB stay, and leaves room on the disk the hosted desk has',()=>{
  assert.equal(DEFAULT_CAP,4.5e8);assert.equal(KEEP,2e7);assert.match(fs.readFileSync(new URL('../runner.mjs',import.meta.url),'utf8'),/dir:join\(dir,'record'\),keepBytes:KEEP,/);const gb=Number(/sizeGB:\s*(\d+)/.exec(fs.readFileSync(new URL('../render.yaml',import.meta.url),'utf8'))[1]);assert.ok(DEFAULT_CAP<=gb*1e9/2);
});
test('D2. one very busy day cannot go over the limit; the desk says so, and the next day is recorded again',t=>{
  const b=box(t);let now=T0;const r=createRecorder({dir:b.dir,now:()=>now,capBytes:50000});
  for(let i=0;i<500;i++){r.record('trade',{i,pad});assert.ok(b.size()<=50000,'over the limit at '+i);}
  assert.match(recLine(r.info()),/full.*tomorrow/i);assert.ok(readEvents(b.dir).length>40,'what fitted is kept');assert.equal(r.info().errors,0);
  now+=DAY;r.record('trade',{day:2});assert.ok(readEvents(b.dir).some(e=>e.data.day===2));assert.doesNotMatch(recLine(r.info()),/full/i);
});
test('D3. during the day the oldest days go first, at once, and today stays whole',t=>{
  const b=box(t),noise=n=>Buffer.from(Array.from({length:n},()=>Math.random()*256)).toString('base64');let now=T0;const r=createRecorder({dir:b.dir,now:()=>now,capBytes:60000});
  for(let d=0;d<3;d++){for(let i=0;i<15;i++)r.record('trade',{d,pad:noise(700)});now+=DAY;r.maintain();}
  assert.ok(new Set(readEvents(b.dir).map(e=>e.data.d)).has(0));
  for(let i=0;i<40;i++){r.record('trade',{d:3,i,pad:noise(700)});assert.ok(b.size()<=60000);}
  const e=readEvents(b.dir);assert.ok(!e.some(x=>x.data.d===0),'the oldest day went');assert.equal(e.filter(x=>x.data.d===3).length,40);
});
test('D4. the limit counts what a restart finds on the disk, and a day packed in pieces reads back the same',t=>{
  const b=box(t);let now=T0;const one=createRecorder({dir:b.dir,now:()=>now,capBytes:5e7});
  const line=JSON.stringify({t:T0,type:'trade',data:{pad:'é'.repeat(5000)}})+'\n';one.record('trade',{first:1});
  fs.appendFileSync(join(b.dir,'2026-12-20.jsonl'),line.repeat(2000));const raw=fs.readFileSync(join(b.dir,'2026-12-20.jsonl'));
  const two=createRecorder({dir:b.dir,now:()=>now,capBytes:raw.length+100});for(let i=0;i<5;i++)two.record('trade',{pad});assert.ok(b.size()<=raw.length+100);
  now+=DAY;two.maintain();assert.deepEqual(fs.readdirSync(b.dir),['2026-12-20.jsonl.gz']);const e=readEvents(b.dir);assert.equal(e.length,2001);assert.equal(e.at(-1).data.pad,'é'.repeat(5000));
});
test('D5. old files are deleted even when packing one fails, as on a full disk; half-made files go too, other files are never touched',t=>{
  const b=box(t);let now=T0;const r=createRecorder({dir:b.dir,now:()=>now,capBytes:30000});
  for(let d=0;d<3;d++){for(let i=0;i<9;i++)r.record('trade',{d,i,pad});now+=DAY;}
  fs.mkdirSync(join(b.dir,'2026-12-20.jsonl.gz')); // packing the first day cannot finish
  fs.writeFileSync(join(b.dir,'2026-12-19.jsonl.gz.tmp'),pad);fs.writeFileSync(join(b.dir,'notes.txt'),'mine');
  createRecorder({dir:b.dir,now:()=>now,capBytes:300}).maintain();
  const left=fs.readdirSync(b.dir);assert.ok(!left.includes('2026-12-20.jsonl'),left.join());assert.ok(!left.some(f=>f.endsWith('.tmp')),left.join());assert.ok(left.includes('notes.txt'));
});
test('D6. at the limit it is cleared down to its newest part, in whole lines, and recording goes on the same day',t=>{
  const b=box(t);let now=T0;const r=createRecorder({dir:b.dir,now:()=>now,capBytes:50000,keepBytes:10000});let low=0,before=0;
  for(let i=0;i<500;i++){now+=1000;assert.equal(r.record('trade',{i,pad}),true,'line '+i);const n=b.size();assert.ok(n<=50000);if(n<before){low++;assert.ok(n>8000&&n<=11000,'left: '+n);}before=n;}
  assert.ok(low>=8,'cleared '+low+' times');const e=readEvents(b.dir).map(x=>x.data.i);assert.equal(e.at(-1),499);assert.deepEqual(e,Array.from({length:e.length},(_,k)=>500-e.length+k),'the newest, none missing');
  assert.equal(r.info().errors,0);assert.doesNotMatch(recLine(r.info()),/tomorrow/);assert.match(recLine(r.info()),/newest 10\.0 KB/);assert.equal(b.size(),r.info().bytes);
});
test('D7. older days go before newer ones; a packed day that does not fit goes whole; other files are never touched',t=>{
  const b=box(t);let now=T0;const r=createRecorder({dir:b.dir,now:()=>now,capBytes:50000,keepBytes:10000});
  fs.writeFileSync(join(b.dir,'2026-12-18.jsonl.gz'),Buffer.alloc(30000));fs.writeFileSync(join(b.dir,'2026-12-19.jsonl'),(JSON.stringify({t:T0-DAY,type:'trade',data:{old:1,pad}})+'\n').repeat(18));fs.writeFileSync(join(b.dir,'notes.txt'),'mine');
  for(let i=0;i<4;i++)r.record('trade',{i,pad});
  assert.deepEqual(fs.readdirSync(b.dir).sort(),['2026-12-19.jsonl','2026-12-20.jsonl','notes.txt']);const e=readEvents(b.dir);assert.equal(e.filter(x=>!x.data.old).length,4);const old=e.filter(x=>x.data.old).length;assert.ok(old>=5&&old<10,'the newest part of yesterday: '+old);
});
test('D8. what a restart finds over the limit is cleared at once: the server has 500 MB of today on its disk now',async t=>{
  const b=box(t),line=JSON.stringify({t:T0,type:'trade',data:{pad}})+'\n';fs.writeFileSync(join(b.dir,'2026-12-20.jsonl'),line.repeat(60));
  const r=createRecorder({dir:b.dir,now:()=>T0,capBytes:50000,keepBytes:10000});await r.tidy();assert.ok(b.size()<=10000&&b.size()>8000,String(b.size()));assert.equal(r.record('trade',{last:1}),true);const e=readEvents(b.dir);assert.equal(e.at(-1).data.last,1);assert.ok(!fs.readdirSync(b.dir).some(f=>f.endsWith('.tmp')));
});
