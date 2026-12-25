// The Pump account (the owner's wish, 2026-12-25): coins with little liquidity that pump suddenly. Buy, take the profit, on to the next coin.
// One coin at a time, so the prices of the other accounts stay quick. Its own practice money beside the other accounts, so its trades show if this works. Paper only: they never count for the lock on real money.
import {WIDE,TRADERS} from './bigrules.mjs';
import {account,createWide,stats,GOAL} from './wide.mjs';
import {rollover} from './strategy.mjs';
export const PUMP=Object.freeze({...WIDE,takeProfitPct:15,stopLossPct:8,timeMs:600000,hold:1}),RISE=10,LOW=20000; // up this many percent within 90 seconds; less than this many dollars in the pool
// All as in createWide.
export function createPump({state,market,...rest}){
  const w=createWide({...rest,state,market,book:account(state,'pump',Date.now()).book,rules:PUMP}),no=w.no;
  w.no=mint=>!(market.rise(mint)>=RISE)?'no sudden pump':!(market.quote(mint)?.liq<LOW)?'too much liquidity for this account':no(mint);
  return w;
}
export function pumpView(state){
  const s=state.pump;if(!s)return null;rollover(s.book);const {row}=stats(s.book,s.since,PUMP),n=row.closed;
  return {since:s.since,row,say:`The Pump account: ${n} of ${GOAL} finished trades.`+(n<GOAL?'':row.net>0?' It made a profit.':' It made no profit.')+` It buys a coin with under $${LOW/1000}k of liquidity that went up ${RISE}% or more within 90 seconds, with ${TRADERS} different traders. It sells at +${PUMP.takeProfitPct}%, -${PUMP.stopLossPct}% or after ${PUMP.timeMs/60000} minutes, and looks for the next one.`};
}
