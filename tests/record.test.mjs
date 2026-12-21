// Upgrade 1: the recorder. Fake data only, no network. The clock is a variable we move by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {createRecorder,readEvents,recLine} from '../record.mjs';
import {createFeed} from '../feed.mjs';
import {tapFeed} from '../engine.mjs';
import {report} from '../desk.mjs';
import {book} from '../strategy.mjs';

const tmp=()=>fs.mkdtempSync(join(os.tmpdir(),'ghost-rec-'));
const D19=Date.UTC(2026,11,19,23,59,58),D20=Date.UTC(2026,11,20,0,0,2),D21=Date.UTC(2026,11,21,12,0,0);
const names=dir=>fs.readdirSync(dir).sort();

test('R1. every event is stored with the time we received it, one file per UTC day, read back in order',()=>{
  const dir=tmp();let T=D19;
  const r=createRecorder({dir,now:()=>T});
  r.record('token',{mint:'m1'});T=D19+1000;r.record('trade',{sig:'s1'});T=D20;r.record('tick',{rows:[]});
  assert.deepEqual(names(dir),['2026-12-19.jsonl','2026-12-20.jsonl']);
  const ev=readEvents(dir);
  assert.deepEqual(ev.map(e=>[e.t,e.type]),[[D19,'token'],[D19+1000,'trade'],[D20,'tick']]);
  assert.deepEqual(ev[0].data,{mint:'m1'});
  assert.deepEqual(readEvents(dir,{from:'2026-12-20',to:'2026-12-20'}).map(e=>e.type),['tick']);
  assert.deepEqual(readEvents(dir,{from:'2026-12-19',to:'2026-12-19'}).length,2);
});

test('R2. old days are compressed, today is not, and compressed days still read back in order',()=>{
  const dir=tmp();let T=D19;
  const r=createRecorder({dir,now:()=>T});
  r.record('token',{n:1});T=D20;r.record('token',{n:2});T=D21;r.record('token',{n:3});
  r.maintain();
  assert.deepEqual(names(dir),['2026-12-19.jsonl.gz','2026-12-20.jsonl.gz','2026-12-21.jsonl']);
  assert.deepEqual(readEvents(dir).map(e=>e.data.n),[1,2,3]);
  assert.deepEqual(readEvents(dir,{from:'2026-12-20',to:'2026-12-21'}).map(e=>e.data.n),[2,3]);
});

test('R3. the disk cap removes the oldest day first and keeps today; size is reported',()=>{
  const dir=tmp();let T=D19;
  const r=createRecorder({dir,now:()=>T,capBytes:1e9});
  const fill=(n)=>{for(let i=0;i<n;i++)r.record('token',{pad:randomBytes(100).toString('hex')});};
  fill(20);T=D20;fill(20);T=D21;fill(2);r.maintain();
  const before=r.info().bytes;
  assert.ok(before>0);
  const two=createRecorder({dir,now:()=>T,capBytes:before-100});
  two.maintain();
  const left=names(dir);
  assert.ok(!left.includes('2026-12-19.jsonl.gz'),'the oldest day went first');
  assert.ok(left.includes('2026-12-21.jsonl'),'today is kept');
  assert.ok(two.info().bytes<=before-100);
  assert.equal(two.info().bytes,left.reduce((a,f)=>a+fs.statSync(join(dir,f)).size,0));
});

test('R4. the desk shows the record size and the cap',()=>{
  assert.match(recLine({bytes:1536,cap:2e9,files:3}),/1\.5 KB of 2\.0 GB.*3 day file/);
  assert.match(recLine(null),/not recording/i);
  const r=report(book(55),[],null,null,[],[],{bytes:5e6,cap:2e9,files:2});
  assert.match(r.recordText,/5\.0 MB/);
});

test('R5. the feed tap records new coins, accepted trades and the SOL price once; a priority mark is recorded with prio:true',()=>{
  const seen=[];const feed=createFeed();tapFeed(feed,(type,data)=>seen.push([type,data]));
  const mint='A'.repeat(40)+'pump',wallet='W'.repeat(44);
  feed.addToken({mint,curve:null,creator:null});
  feed.addToken({mint,prio:true});feed.addToken({mint,prio:true}); // renewed every scan: recorded once per 30 s
  feed.setSolUsd(100);feed.setSolUsd(-5);
  const t={sig:'S'.repeat(60),mint,wallet,side:'buy',sol:1,tokens:1e7,price:1e-7,time:Date.now()};
  assert.equal(feed.ingest(t),true);assert.equal(feed.ingest(t),false);assert.equal(feed.ingest({...t,sol:0}),false);
  assert.deepEqual(seen.map(x=>x[0]),['token','token','sol','trade']);
  assert.equal(seen[1][1].prio,true);
  assert.equal(seen[3][1].sig,t.sig);assert.equal(seen[2][1],100);
});
