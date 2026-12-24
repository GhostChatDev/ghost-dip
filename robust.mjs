// Is the paper book real, or was it luck? Pure code, no network, no model, no wallet.
// The rule (from the trading-desk posts the owner sent): tune on the first 70% of the closes, then judge on the
// last 30% that were never looked at. A score below the bar means luck cannot be ruled out, so no live money.
// "If it is not logged, it did not happen": a close without its full journal line is counted and refused.

import {inPairs} from './held.mjs';
export const SPLIT=0.7;      // the first 70% of the closes is the part we looked at while tuning
export const BAR=3.0;        // the luck bar: a score under 3.0 could come from luck alone
export const MIN_HOLDOUT=30; // fewer held-out closes than this proves nothing either way

// Money in whole cents. A float like 0.1+0.2 never decides a verdict.
const cents=x=>Math.round(x*100);

// One close per buy, exactly as liveGate counts them: a sell with no open buy is not a close.
// A close needs time, qty, price and fee on both lines; anything missing is a broken line, counted, never guessed.
function closesOf(log){
  const out=[];
  let missing=0, broken=0, open=null;
  for(const f of inPairs(log)){
    if(f?.mode!=='paper')continue;
    const good=Number.isFinite(f.time)&&Number.isFinite(f.qty)&&f.qty>0&&Number.isFinite(f.price)&&f.price>0&&Number.isFinite(f.fee)&&f.fee>=0;
    if(f.side==='buy'){
      if(!good){broken++;open=null;continue;}
      open={time:f.time,qty:f.qty,price:f.price,fee:f.fee};
      continue;
    }
    if(f.side!=='sell'){broken++;continue;}
    if(!good){broken++;open=null;continue;}
    if(!open)continue; // a sell with no open buy is not a close
    out.push({time:f.time,net:cents(f.qty*f.price)-cents(f.fee)-(cents(open.qty*open.price)+cents(open.fee))});
    open=null;
  }
  return {closes:out,missing:broken};
}

// Mean and standard error of the net cents. With fewer than 2 closes there is no spread, so no score.
function stats(list){
  const n=list.length;
  if(!n)return {n:0,mean:0,se:null,score:null};
  const mean=list.reduce((a,b)=>a+b,0)/n;
  if(n<2)return {n,mean,se:null,score:null};
  const v=list.reduce((a,b)=>a+(b-mean)**2,0)/(n-1);
  const se=Math.sqrt(v/n);
  return {n,mean,se,score:se>0?mean/se:null};
}

// The verdict for one paper log. Every field is real or null: nothing is filled in to look good.
//  verdict: 'no closes' | 'no score' | 'not enough held-out closes' | 'luck possible' | 'failed on new data' | 'real'
export function robust(log){
  const {closes,missing}=closesOf(log);
  const cut=Math.floor(closes.length*SPLIT);
  const tune=stats(closes.slice(0,cut).map(c=>c.net));
  const hold=stats(closes.slice(cut).map(c=>c.net));
  const base={closes:closes.length,tune,holdout:hold,missing,bar:BAR,minHoldout:MIN_HOLDOUT,score:hold.score};
  if(!closes.length)return {...base,verdict:'no closes',said:'No closed paper trades yet, so there is nothing to judge.'};
  // No spread at all (every held-out close the same number) is not proof either: it is treated as unjudgeable.
  if(!hold.n||hold.score===null)return {...base,verdict:'no score',said:`${hold.n} held-out close(s) give no spread, so they cannot be judged: luck cannot be ruled out.`};
  if(hold.n<MIN_HOLDOUT)return {...base,verdict:'not enough held-out closes',said:`Only ${hold.n} held-out closes; ${MIN_HOLDOUT} are needed before any verdict.`};
  if(hold.mean<=0)return {...base,verdict:'failed on new data',said:`The held-out trades lose money (${fmtUsd(hold.mean)} a trade), so the edge failed on data it never saw.`};
  if(tune.n>=MIN_HOLDOUT&&hold.mean<tune.mean)return {...base,verdict:'failed on new data',said:`Held-out trades are worse than the tuned part (${fmtUsd(hold.mean)} vs ${fmtUsd(tune.mean)} a trade): the edge did not carry over.`};
  if(hold.score<BAR)return {...base,verdict:'luck possible',said:`Score ${hold.score.toFixed(2)} is under ${BAR}: luck cannot be ruled out.`};
  return {...base,verdict:'real',said:`Score ${hold.score.toFixed(2)} on ${hold.n} held-out closes, ${fmtUsd(hold.mean)} a trade: the edge survived data it never saw.`};
}

export const fmtUsd=c=>{const n=Math.round(c)/100;return (n<0?'-$':'$')+Math.abs(n).toFixed(2);}; // c is whole cents

// One line for the desk. No numbers invented: a dash where there is nothing to show.
export function robustLine(r){
  if(!r||!r.closes)return 'Proof: - (no closed paper trades yet'+(r&&r.missing?`; ${r.missing} line(s) missing, not counted`:'')+')';
  const part=s=>s&&s.n?`${s.n} closes ${fmtUsd(s.mean)}/trade${s.score===null?'':` score ${s.score.toFixed(2)}`}`:'-';
  return `Proof: tune ${part(r.tune)} · held out ${part(r.holdout)} · ${r.verdict}${r.missing?` · ${r.missing} line(s) missing, not counted`:''}`;
}
