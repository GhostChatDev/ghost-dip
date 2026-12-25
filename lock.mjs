// The lock on real money after the practice accounts moved to bigger coins (wide.mjs, 2026-12-25). Real money still trades by RULES in strategy.mjs
// (small coins), so only practice trades in coins of that size say anything about it. This makes the lock stricter, never looser.
import {liveGate,RULES} from './strategy.mjs';
import {inPairs} from './held.mjs';
export function realGate(state,aiSpent=0){
  let small=true;const log=[];
  for(const f of inPairs(state.paper.log)){if(f.side==='buy')small=!(f.at?.cap>RULES.exitCap);if(small)log.push(f);} // a coin over the size where real money sells it
  return liveGate({log},aiSpent);
}
// For the page: the count of the practice account as it is. other = it does not open real money, because it trades by other rules.
export function pageGate(state,aiSpent=0){const real=realGate(state,aiSpent),all=liveGate(state.paper,aiSpent);return {...all,ok:real.ok,...(all.closes>real.closes?{other:true}:{})};}
