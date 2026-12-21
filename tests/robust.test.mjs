import test from 'node:test';
import assert from 'node:assert/strict';
import {robust,robustLine,fmtUsd,BAR,MIN_HOLDOUT,SPLIT} from '../robust.mjs';

// A paper log made from a list of net results in whole cents. Price 1, qty 10, no fee: the sell price carries the profit.
// Every line is complete (time, qty, price, fee), so nothing is a broken journal line.
const log=nets=>{
  const out=[];
  nets.forEach((net,i)=>{
    const qty=10,price=1;
    out.push({time:i*2+1,mode:'paper',side:'buy',qty,price,fee:0});
    out.push({time:i*2+2,mode:'paper',side:'sell',qty,price:price+net/100/qty,fee:0});
  });
  return out;
};
// Alternating win/loss nets, so the held-out part has a real spread.
const alternate=(n,win,loss)=>Array.from({length:n},(_,i)=>i%2?win:loss);

test('1. empty log: no closes, no score, no invented numbers',()=>{
  const r=robust([]);
  assert.equal(r.closes,0);
  assert.equal(r.verdict,'no closes');
  assert.equal(r.score,null);
  assert.equal(r.missing,0);
  assert.match(robustLine(r),/^Proof: - \(no closed paper trades yet\)$/);
  assert.equal(robustLine(null),'Proof: - (no closed paper trades yet)');
});

test('2. one close: a single trade cannot be judged (luck cannot be ruled out)',()=>{
  const r=robust(log([500]));  // +$5.00
  assert.equal(r.closes,1);
  assert.equal(r.verdict,'no score');
  assert.equal(r.holdout.n,1);
  assert.equal(r.holdout.score,null);
  assert.equal(fmtUsd(r.holdout.mean),'$5.00');
  assert.match(robustLine(r),/held out 1 closes \$5\.00\/trade/);
});

test('3. luck only: a small win rate with wide swings stays under the 3.0 bar',()=>{
  const r=robust(log(alternate(100,500,-480)));  // +$5.00 then -$4.80, 50/50
  assert.equal(r.closes,100);
  assert.equal(r.tune.n,70);
  assert.equal(r.holdout.n,30);
  assert.ok(r.holdout.mean>0,'the held-out part does make a little money');
  assert.ok(r.holdout.score<BAR,`score ${r.holdout.score} must be under ${BAR}`);
  assert.equal(r.verdict,'luck possible');
});

test('4. a real edge: steady gains on data the bot never looked at score over the bar',()=>{
  const nets=alternate(100,500,300);  // +$5.00 then -$3.00, every held-out close is a win or a small loss
  const r=robust(log(nets));
  assert.equal(r.holdout.n,30);
  assert.equal(fmtUsd(r.holdout.mean),'$4.00');
  assert.ok(r.holdout.score>=BAR,`score ${r.holdout.score} must be at or over ${BAR}`);
  assert.equal(r.verdict,'real');
  assert.match(r.said,/held-out closes/);
});

test('5. failed on new data: the tuned part wins and the held-out part loses',()=>{
  const nets=[...Array.from({length:70},(_,i)=>i%2?500:-400),...Array.from({length:30},(_,i)=>i%2?100:-900)];
  const r=robust(log(nets));
  assert.ok(r.tune.mean>0,'the tuned part makes money');
  assert.ok(r.holdout.mean<0,'the held-out part loses money');
  assert.equal(r.verdict,'failed on new data');
});

test('5b. failed on new data: held-out closes are worse than the tuned ones',()=>{
  const nets=[...alternate(70,900,-300),...alternate(30,400,-380)];
  const r=robust(log(nets));
  assert.ok(r.holdout.mean>0);
  assert.ok(r.holdout.mean<r.tune.mean);
  assert.equal(r.verdict,'failed on new data');
});

test('6. not enough held-out closes yet: a verdict is refused, not guessed',()=>{
  const r=robust(log(alternate(60,500,300)));  // 60 * 0.7 = 42 tuned, 18 held out
  assert.equal(r.holdout.n,18);
  assert.ok(r.holdout.n<MIN_HOLDOUT);
  assert.equal(r.verdict,'not enough held-out closes');
  assert.match(r.said,new RegExp(String(MIN_HOLDOUT)));
});

test('7. a close with no full journal line is counted as missing and never used',()=>{
  const good=log(alternate(10,500,300));
  const bad=[
    ...good,
    {time:100,mode:'paper',side:'buy',qty:10,price:1,fee:0},
    {time:101,mode:'paper',side:'sell',qty:10,price:1.2}  // no fee: the line is incomplete
  ];
  const r=robust(bad);
  assert.equal(r.missing,1);
  assert.equal(r.closes,10,'the broken close is not counted as a close');
  assert.match(robustLine(r),/1 line\(s\) missing, not counted/);
});

test('8. a sell with no open buy is not a close (the same rule as liveGate)',()=>{
  const r=robust([{time:1,mode:'paper',side:'sell',qty:10,price:1.2,fee:0}]);
  assert.equal(r.closes,0);
  assert.equal(r.missing,0);
  assert.equal(r.verdict,'no closes');
});

test('9. real money in cents: a fee is taken off each side, and float money never decides',()=>{
  // buy 10 @ $0.10 = $1.00 + $0.10 fee = $1.10; sell 10 @ $0.20 = $2.00 - $0.10 fee = $1.90 -> net $0.80 = 80 cents
  const r=robust([{time:1,mode:'paper',side:'buy',qty:10,price:0.1,fee:0.1},{time:2,mode:'paper',side:'sell',qty:10,price:0.2,fee:0.1}]);
  assert.equal(r.closes,1);
  assert.equal(r.holdout.mean,80);
  assert.equal(fmtUsd(r.holdout.mean),'$0.80');
  // 0.1 + 0.2 in floats is 0.30000000000000004: whole cents keep the sum exact
  const three=robust(log([10,20,30]));
  assert.equal(three.closes,3);
  assert.equal(three.tune.n,2);
  assert.equal(three.tune.mean,15);
  assert.equal(three.holdout.mean,30);
  assert.equal(fmtUsd(three.tune.mean+three.holdout.mean),'$0.45');
});

test('10. the split is 70/30 and the bar is written down for the desk',()=>{
  assert.equal(SPLIT,0.7);
  assert.equal(BAR,3.0);
  const r=robust(log(alternate(100,500,300)));
  assert.equal(r.tune.n+r.holdout.n,r.closes);
  assert.equal(r.tune.n,70);
  assert.equal(r.bar,BAR);
});

test('11. the formula is held by the test: a score from the mean alone, or with no standard error, cannot pass',()=>{
  // The real log: score is mean / standard error. If someone changes the formula, this number must change too.
  const r=robust(log(alternate(100,500,300)));
  assert.equal(r.verdict,'real');
  const mean=r.holdout.mean, se=r.holdout.se;
  assert.ok(mean>0&&se>0,'a real edge has a positive mean and a positive standard error');
  assert.equal(r.score,mean/se,'the score is the mean divided by the standard error, not the mean alone');
  assert.ok(Math.abs(se-18.57)<1,'the standard error is the spread over n, not the mean');
  // A log where the mean is high but the spread is huge must NOT pass: that is exactly what "luck possible" means.
  // If the formula ever became "mean only", this case would come out 'real' and this test would fail.
  // (+5.00, -4.80): mean +$0.10 a trade (looks like an edge) but the t is 0.11, far under the 3.0 bar.
  const lucky=robust(log(alternate(100,500,-480)));
  assert.ok(lucky.holdout.mean>0,'the mean alone looks like an edge');
  assert.equal(fmtUsd(lucky.holdout.mean),'$0.10');
  assert.equal(lucky.verdict,'luck possible','high mean with a huge spread is luck, not an edge');
  assert.ok(lucky.holdout.score<BAR);
  // A log with no spread cannot pass either (already covered, kept here as the formula's other edge).
  const flat=robust(log(Array.from({length:100},()=>300)));
  assert.equal(flat.verdict,'no score');
});
