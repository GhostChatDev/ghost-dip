// The lock on real money after the practice accounts moved to bigger coins (wide.mjs, 2026-12-25). Real money still trades by RULES in strategy.mjs
// (small coins), so only practice trades in coins of that size say anything about it. This makes the lock stricter, never looser.
import {liveGate,RULES} from './strategy.mjs';
import {inPairs} from './held.mjs';
// Two things must be true: 200 closed trades with small coins made a profit, and the practice account as a whole did not lose money either.
export function realGate(state,aiSpent=0){
  let small=true;const log=[],first=state.big?.first??state.big?.since??Infinity;
  for(const f of inPairs(state.paper.log)){if(f.side==='buy')small=f.time<first&&!(f.at?.cap>RULES.exitCap);if(small)log.push(f);} // not over the size where real money sells it, and bought before the account left those rules: the new ones buy small coins too
  const g=liveGate({log},aiSpent),all=liveGate(state.paper,aiSpent);
  return g.ok&&!all.ok?{...g,ok:false,net:all.net,reason:all.reason}:g;
}
// The trades since the account moved to the new rules: only these say something about them.
export function sinceMove(state){
  let ok=true;const from=state.big?.since??0,log=[];
  for(const f of inPairs(state.paper?.log)){if(f.side==='buy')ok=f.time>=from;if(ok)log.push(f);}
  return log;
}
// For the page: how the new rules do. other = while real money is locked: these trades do not open it, because it trades by other rules.
export function pageGate(state,aiSpent=0){const real=realGate(state,aiSpent),now=liveGate({log:sinceMove(state)},Math.max(0,aiSpent-(state.big?.aiFrom??0)));return {...now,ok:real.ok,...(real.ok?{}:{other:true})};}
