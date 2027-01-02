// The rules of every practice account since 2026-12-25: the coins of market.mjs (the owner's choice). They began as a test in a second
// account; the same day the owner moved their own account to them. The accounts before that stay saved in state.past. Paper only: real money
// keeps its own rules, so these trades never open its lock (lock.mjs).
import {sure} from './luck.mjs';
import {rollover} from './strategy.mjs';
import {WIDE,GROWN,GROW,TRADERS,JUMP,SIZE_SAY,kM} from './bigrules.mjs';
import {aiTotal} from './roles.mjs';
import {shadowBook} from './engine.mjs';
import {closedTrades} from './learn.mjs';
import {heldOf} from './held.mjs';

export {WIDE,TRADERS};
export const GOAL=200; // finished trades in each account before a verdict
const ALL_REST=15000,REST=45000,VERSION=3;
// The saved account. One that was made with other rules is put away with its trades, and the count starts again.
export function account(state,key,now){
  const was=state[key];if(was&&was.v!==VERSION){(state.past??=[]).push({key,until:now,...was});delete state[key];}
  return state[key]??={v:VERSION,since:now,book:shadowBook(state.paper)};
}

// The move of the owner's own account to these rules, once for each change of them. first = when it left the small-coin rules (lock.mjs). Its money and trades stay. The accounts it replaces (the rule test, the ones where the AI or a sudden pump decided, the copies without the AI
// and with other exits) had other rules or are the same now: they are put away with their trades.
export function moveUp(state,now=Date.now()){
  if(state.big?.v===4)return; // 1 = bigger coins, 2 = up to $500k with any liquidity, 3 = one agent that buys a sudden jump, 4 = TP1 and TP2, up to $1M
  // From 3 only the count starts again: the same agent with two targets and more sizes. jumpFrom = when 3 began: older trades had other targets.
  if(state.big?.v===3){state.big={v:4,since:now,jumpFrom:state.big.since,first:state.big.first??state.big.since,aiFrom:state.ai?aiTotal(state.ai):0};return;}
  for(const key of ['wide','rules','tests','brain','pump'])if(state[key]){(state.past??=[]).push({key,until:now,...state[key]});delete state[key];}
  // The plan and the finished trades of the AI team go with them: they were about other rules. Its bill of today stays.
  const t=state.team,done=t?.rows?.filter(r=>r.done)??[];if(t&&(t.plan||done.length)){(state.past??=[]).push({key:'team',until:now,plan:t.plan??null,rows:done});delete t.plan;t.rows=(t.rows??[]).filter(r=>!r.done);}
  state.big={v:4,since:now,jumpFrom:now,first:state.big?.first??state.big?.since??now,aiFrom:state.ai?aiTotal(state.ai):0}; // aiFrom = the AI money of before, so the cards do not take it off the new rules
}
// Has it made money with these rules? Their finished trades: enough of them, with a profit in total after fees (GROW in bigrules.mjs).
export function proven(state){
  const since=state.big?.since;if(!since)return {n:0,net:0,ok:false};
  const list=closedTrades(state.paper.log).filter(t=>t.in>=since),net=list.reduce((n,t)=>n+t.net,0);
  return {n:list.length,net,ok:list.length>=GROW.after&&net>0};
}
// The rules a buy is made with now: bigger buys for bigger coins only while it is proven.
export const rulesNow=state=>proven(state).ok?GROWN:WIDE;
const lost=fair=>Math.round((1-fair)*100);
// The sizes in words, from GROW itself (the biggest first there; read upwards here).
function sizesSay(state){
  const p=proven(state),steps=[...GROW.sizes].reverse(),big=steps.map(([over,usd])=>usd/WIDE.stake+' SOL above $'+kM(over)).join(' and ');
  return p.ok?'Each buy is 1 SOL up to $'+kM(steps[0][0])+', '+big+', because it has made money over '+p.n+' finished trades.'
    :'Each buy is 1 SOL. After '+GROW.after+' finished trades that made money in total, bigger coins get '+big+'. Now: '+Math.min(p.n,GROW.after)+' of '+GROW.after+(p.n?', '+(p.net<0?'-':'+')+'$'+Math.abs(p.net).toFixed(2):'')+'.';
}

// book = the account; without it a second one of its own (state.wide). quotes(q,usd) = its own price questions. calm() = the first account and the coin finder do not need Jupiter right now. save() = after a buy or a sale.
// market = where its coins and prices come from (market.mjs). news(mint) = why the models say to wait or to skip it, or null (brain.mjs).
export function createWide({state,market,book=null,quotes=null,calm=()=>true,save=()=>{},news=()=>null,rules=WIDE,now=()=>Date.now()}){
  book??=account(state,'wide',now()).book;
  const resting=new Map();let until=0;
  const people=mint=>market?.traders(mint)??0;
  return {market,people,calm,book,rules,save,
    // For the owner's own account: a coin with a bad offer rests, so the next one gets a turn.
    quotes:quotes&&(async(q,usd)=>{const o=await quotes(q,usd);if(!o)resting.set(q.mint,now()+REST);return o;}),job:null,
    // Why this account may not buy the coin now, or null.
    no:mint=>resting.get(mint)>now()?'its price offer was not good a moment ago':people(mint)<TRADERS?'fewer than '+TRADERS+' different traders':news(mint),
    // May it ask for a price in this look? Asked once, before the look: its own questions must not stop its own buy halfway.
    turn:()=>until<=now()&&calm(),
    // One price question in 15 seconds is enough for this account: Jupiter allows few, and the first account needs them. A coin that was not
    // bought rests longer, so the next one gets a turn.
    after(result,mint){for(const [m,t] of resting)if(t<=now())resting.delete(m);until=now()+ALL_REST;if(!/^Buy/.test(result))resting.set(mint,now()+REST);}
  };
}

const r2=x=>Math.round(x*100)/100,mean=l=>l.reduce((n,x)=>n+x,0)/l.length;
export function stats(b,since,r){
  const list=closedTrades(b.log).filter(t=>t.in>=since),pct=list.map(t=>t.pct);let sum=0,peak=0,drop=0;
  for(const t of list){sum+=t.net;peak=Math.max(peak,sum);drop=Math.max(drop,peak-sum);}
  return {list,pct,row:{closed:list.length,wins:list.filter(t=>t.net>0).length,avg:list.length?r2(mean(pct)):null,net:r2(sum),drop:r2(drop),open:heldOf(b).length,paused:b.daily<=-(r.dayLossUsd??2)}};
}
// Did b do better a trade than a? A difference is only called one when it is twice as big as its own noise.
export function better(a,b,who){
  const v=l=>{const m=mean(l);return l.reduce((n,x)=>n+(x-m)**2,0)/(l.length-1)/l.length;},s=(mean(b)-mean(a))/Math.sqrt(v(a)+v(b)||1e-9);
  return s>=2?who+' did clearly better a trade.':s<=-2?who+' did clearly worse a trade.':'No clear difference a trade.';
}
// The owner's account from the moment it began with these rules. next = the second account, while there is one.
export function wideView(state){
  const w=state.wide,since=state.big?.since??w?.since;if(!since)return null;
  rollover(state.paper);if(w)rollover(w.book);
  const a=stats(state.paper,since,WIDE),b=w?stats(w.book,since,WIDE):null,na=a.pct.length,nb=b?.pct.length;
  let say=!b?`Ghost Dip: ${na} of ${GOAL} finished trades with these rules.`+(na<GOAL?' Too early to say if they work.':a.row.net>0?' They made a profit so far.':' They made no profit so far.')
    :`Too early to say which is better: ${na} of ${GOAL} finished trades with your rules, ${nb} of ${GOAL} with the new rules.`;
  if(b&&na>=GOAL&&nb>=GOAL)say=better(a.pct,b.pct,'The new rules')+(b.row.net>0?' They made a profit so far.':' They made no profit so far.');
  return {since,goal:GOAL,sure:sure(a.pct),now:a.row,next:b?.row??null,say,rules:{size:SIZE_SAY,hold:WIDE.hold,stake:WIDE.stake,sizes:sizesSay(state),cost:'A coin that loses over '+lost(WIDE.smallFair)+'% when bought and sold straight back is left out if it is worth up to $'+kM(WIDE.splitOver)+', and over '+lost(.97)+'% if it is bigger.',dayLoss:WIDE.dayLossUsd,pause:WIDE.pauseAfterStops,now:'up '+JUMP+'% or more in 2 minutes · '+text(WIDE)+' or after '+WIDE.timeMs/60000+' minutes · '+TRADERS+' different traders · any liquidity'},
    rows:(b??a).list.slice(-5).reverse().map(t=>({mint:t.mint,out:t.out,pct:r2(t.pct),net:r2(t.net),why:t.why}))};
}
const text=r=>SIZE_SAY+' · up to $'+kM(r.splitOver)+' sell all at +'+r.takeProfitPct+'% · bigger: TP1 half at +'+r.takeProfitPct+'%, TP2 the rest at +'+r.tp2Pct+'% or back at the buy price · stop -'+r.stopLossPct+'%';
