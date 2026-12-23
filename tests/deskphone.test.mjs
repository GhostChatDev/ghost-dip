// Step 1: on a phone (412 px) with the paper details open, the desk is ONE column and nothing runs past the right edge.
// The phone rule must come after `body.details main{...}` (230px + rest), or it is cancelled: that was the bug in the owner's photo.
import test from 'node:test';
import assert from 'node:assert/strict';
import {desk} from '../desk.mjs';

const page=async t=>{const {server,url}=await desk(0,()=>({}),()=>{});t.after(()=>server.close());return (await fetch(new URL('/',url).href)).text();};

test('the one-column phone rule is written after the details rule, so nothing overrides it',async t=>{
  const css=await page(t);
  const detail=css.lastIndexOf('body.details main{grid-template-columns:230px');
  const fix=css.indexOf('@media(max-width:900px){body.details main,.right{grid-template-columns:minmax(0,1fr)}');
  assert.ok(detail>0,'the details grid exists');
  assert.ok(fix>detail,'the phone rule comes after the details rule');
  const inPhone=css.slice(fix,css.indexOf('\n',fix));
  assert.match(inPhone,/\.id\{flex-wrap:wrap\}/,'the header line wraps');
  assert.match(inPhone,/main section\{min-width:0;overflow-wrap:anywhere\}/,'cards never push wider than the screen');
});

test('the page tells phones it is made for them',async t=>{
  const css=await page(t);
  assert.match(css,/<meta name="viewport" content="width=device-width, ?initial-scale=1">/);
});
