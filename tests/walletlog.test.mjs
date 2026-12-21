import test from 'node:test';
import assert from 'node:assert/strict';
import {addWalletPoint,walletSeries,WALLET_POINTS} from '../walletlog.mjs';

test('a real balance read adds a point; no read adds nothing',()=>{
  const b={};
  assert.equal(addWalletPoint(b,null,1000),false);
  assert.equal(addWalletPoint(b,{usdc:NaN},1000),false);
  assert.equal(addWalletPoint(b,{usdc:-1},1000),false);
  assert.equal(addWalletPoint(b,{usdc:10},1000),true);
  assert.deepEqual(walletSeries(b),[10]);
});
test('the same balance is kept once a minute; a changed balance is kept at once (not twice in 5 s)',()=>{
  const b={};addWalletPoint(b,{usdc:10},0);
  assert.equal(addWalletPoint(b,{usdc:10},30000),false);
  assert.equal(addWalletPoint(b,{usdc:10},61000),true);
  assert.equal(addWalletPoint(b,{usdc:9.5},63000),false,'a second read within 5 s is the same moment');
  assert.equal(addWalletPoint(b,{usdc:9.5},70000),true);
  assert.deepEqual(walletSeries(b),[10,10,9.5]);
});
test('only the last points are kept, and a bad saved line is skipped',()=>{
  const b={};
  for(let i=0;i<WALLET_POINTS+50;i++)addWalletPoint(b,{usdc:i},i*100000);
  assert.equal(b.wallet.length,WALLET_POINTS);assert.equal(walletSeries(b).at(-1),WALLET_POINTS+49);
  assert.deepEqual(walletSeries({wallet:[{t:1,usdc:2},null,{t:2,usdc:'x'}]}),[2]);
  assert.deepEqual(walletSeries({}),[]);
});
