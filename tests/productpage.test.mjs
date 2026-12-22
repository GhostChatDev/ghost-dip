import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {desk} from '../desk.mjs';

test('design/reference.jpg is the original desk picture',()=>{
  const file=readFileSync(new URL('../design/reference.jpg',import.meta.url));
  assert.equal(file.length,283986);
  assert.equal(createHash('sha256').update(file).digest('hex'),'dd1439681c415657642080a9d4e8aaccf013e7fea3703b27d9fd6e7a200b1bb4');
});

test('the served page names no AI model',async t=>{
  const {server,url}=await desk(0,()=>({}),()=>{});t.after(()=>server.close());
  const page=await (await fetch(new URL('/',url).href)).text();
  assert.doesNotMatch(page,/grok|deepseek|x-ai\//i);
  assert.doesNotMatch(page,/s\.model|unknown model/,'the model id from /status is never shown');
  assert.match(page,/AI analyst/);assert.match(page,/AI risk check/);
});
