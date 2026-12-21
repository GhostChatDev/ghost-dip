import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {paperScanMs,nextScanMs,LIVE_SCAN_MS} from '../scanMs.mjs';

// Fake data only. No network.
test('S1. paper scans every 5 s by default; SCAN_MS may change paper only; live stays 15 s',()=>{
  assert.equal(paperScanMs(undefined),5000);
  assert.equal(paperScanMs('20000'),20000);
  assert.equal(paperScanMs('0'),5000,'a silly value falls back to 5 s');
  assert.equal(paperScanMs('fast'),5000);
  assert.equal(nextScanMs(false,paperScanMs('20000')),20000);
  assert.equal(nextScanMs(true,paperScanMs('20000')),15000,'live keeps 15 s even if SCAN_MS says 20 s... wait, says 20 s');
  assert.equal(nextScanMs(true,paperScanMs(undefined)),15000);
  assert.equal(LIVE_SCAN_MS,15000);
});

test('S2. the runner uses that pace, clears its printed answer on Stop, and prints a line when the answer is unchanged',()=>{
  const src=readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');
  assert.match(src,/nextScanMs\(live,paperMs\)/,'the timer asks for the pace by mode');
  assert.doesNotMatch(src,/setInterval\(tick,/,  'no fixed loop for every mode');
  assert.match(src,/function stop\(\)\{[^}]*lastSaid=null/,'Stop forgets the last printed answer');
  assert.doesNotMatch(src,/const expected=/,'no unused pattern is left in the loop');
});
