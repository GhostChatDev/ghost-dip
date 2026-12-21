import test from 'node:test';
import assert from 'node:assert/strict';
import {traderScan} from '../zone.mjs';
import {deskPage} from '../deskpage.mjs';

const w=n=>String(n).repeat(44);
const coin=(mint,buyers,top=[])=>({mint,buyers,topBuyers:top});

test('FOMO traders are wallets that bought 3+ different coins; pump traders are ranked by SOL bought',()=>{
  const coins=[
    coin('A',[w(1),w(2),w(3)],[{wallet:w(1),sol:2},{wallet:w(2),sol:0.1}]),
    coin('B',[w(1),w(2)],[{wallet:w(1),sol:1}]),
    coin('C',[w(1),w(4)],[{wallet:w(1),sol:3},{wallet:w(4),sol:5}])];
  const s=traderScan(coins);
  assert.deepEqual(s.fomo.map(t=>t.wallet),[w(1)],'only wallet 1 bought 3 different coins');
  assert.equal(s.fomo[0].coins,3);
  assert.deepEqual(s.pump.map(t=>t.wallet),[w(1),w(4),w(2)],'ranked by SOL: 6, 5, 0.1');
  assert.equal(s.pump[0].sol,6);
  assert.equal(s.wallets,4);
});

test('nothing is invented: no buyer data or bad addresses give empty lists',()=>{
  assert.deepEqual(traderScan([]),{fomo:[],pump:[],wallets:0});
  assert.deepEqual(traderScan([{mint:'A'},{mint:'B',buyers:['short','0OIl']},{mint:'C',buyers:null}]),{fomo:[],pump:[],wallets:0});
  assert.equal(traderScan([coin('A',[w(1),w(2),w(3)])]).pump.length,0,'no SOL amounts known: no pump ranking');
});

test('the page shows the trader scan and says it is a view only',()=>{
  assert.match(deskPage,/id="traders"/);
  assert.match(deskPage,/FOMO traders/);
  assert.match(deskPage,/Pump\.fun traders/);
  assert.match(deskPage,/nothing here places a trade/);
});
