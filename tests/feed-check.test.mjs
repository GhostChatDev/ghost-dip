import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeed} from '../feed.mjs';
import {summarize} from '../feed-check.mjs';

// Fake data only. No network.
const mint='A'.repeat(40)+'pump';

test('FC1. feed-check prints trades stored, refusals, price ages and coins in range',()=>{
  const f=createFeed();f.setSolUsd(150);f.setLink('portal',true,'ok');f.setLink('rpc',true,'ok');f.touch();
  f.refuse('not from the Pump program');f.refuse('not from the Pump program');
  const out=summarize(f,{stored:0,seconds:60});
  assert.match(out,/Trades stored: 0/);
  assert.match(out,/Refusals: 2.*not from the Pump program: 2/);
  assert.match(out,/FEED BLIND/);
  assert.match(out,/Coins in the \$8k–15k range: 0/);
  f.ingest({sig:'t'.repeat(60),mint,wallet:'W'.repeat(44),side:'buy',sol:0.5,tokens:1e6,price:5e-7,time:Date.now()-2000});
  const out2=summarize(f,{stored:1,seconds:60});
  assert.match(out2,/Trades stored: 1/);
  assert.match(out2,/Coins with a live price: 1 · price age newest [12]\.\d s/);
  assert.match(out2,/Feed live/);
});
