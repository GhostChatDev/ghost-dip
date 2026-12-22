import test from 'node:test';
import assert from 'node:assert/strict';
import {deskPage} from '../deskpage.mjs';
import {report} from '../desk.mjs';
import {book,RULES,exitReason} from '../strategy.mjs';

test('the FEED card gets the real age of the last feed message',()=>{
  const up={up:true,blind:false,tradeAge:2300,mints:3,portal:{up:true,why:''},rpc:{up:true,why:''}};
  assert.deepEqual(report(book(55),[],up).feed,{up:true,blind:false,ageSec:2});
  assert.equal(report(book(55),[],{...up,tradeAge:null}).feed.ageSec,null,'no message yet: no age');
  assert.equal(report(book(55),[],null).feed,null,'no feed: nothing made up');
});

test('one stop only: a rule set without stopLossPct still stops at 8%',()=>{
  const b=book(55);b.pos={mint:'A'.repeat(44),price:1,qty:5,cost:5,time:Date.now()};
  const at=p=>({mint:b.pos.mint,cap:10000,price:p,at:Date.now()});
  const noStop={...RULES};delete noStop.stopLossPct;
  assert.equal(exitReason(b,at(0.93),false,noStop),null,'-7% holds');
  assert.equal(exitReason(b,at(0.91),false,noStop),'stop','-9% sells at the 8% stop, not at 12%');
});

test('real mode keeps the paper portfolio graph on the page',()=>{
  // Real mode hides every right-column panel except the receipts; the next rule puts the paper portfolio graph back.
  assert.match(deskPage,/body\.real main \.right>section:not\(#portfolio\)\{display:none\}\s*\/\*[^]*?\*\/\s*body\.real main \.right>section#pgraph\{display:block\}/);
});
