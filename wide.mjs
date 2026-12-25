// The rule test: a second paper account that finds its own coins with the owner's new rules (2026-12-25), beside the first account and with
// its own practice money. Same scans, same price offers, same safety checks. Paper only: it never counts for the lock on real money, and
// nothing here changes a rule. The first account always goes first (its own look in engine.mjs, extra places in net.mjs, empty room in radar.mjs).
import {PAPER,rollover} from './strategy.mjs';
import {shadowBook} from './engine.mjs';
import {closedTrades} from './learn.mjs';
import {heldOf} from './held.mjs';

// dayLossUsd: as the other practice accounts (testbooks.mjs). With $2 it would stop after two or three losses of 15% and show nothing.
export const WIDE=Object.freeze({...PAPER,capMin:4000,capMax:20000,takeProfitPct:30,stopLossPct:15,dayLossUsd:10});
export const TRADERS=20,GOAL=200; // different wallets that bought or sold in the last 5 minutes; finished trades in each account before a verdict
const ALL_REST=15000,REST=45000,WINDOW=300000;

// quotes(q,usd) = its own price questions. calm() = the first account and the coin finder do not need Jupiter right now. save() = after a buy or a sale.
// feed() = the live feed or null. traders(mint) = Jupiter's count or null: the live link misses some trades, so the higher number counts.
export function createWide({state,feed,traders=()=>null,quotes=null,calm=()=>true,save=()=>{},now=()=>Date.now()}){
  state.wide??={since:now(),book:shadowBook(state.paper)};
  const resting=new Map();let until=0;
  const people=mint=>{const t=now(),seen=new Set((feed()?.trades(mint)??[]).filter(x=>t-x.time<=WINDOW).map(x=>x.wallet)).size;return Math.max(seen,traders(mint)??0);};
  return {people,calm,book:state.wide.book,rules:WIDE,quotes,save,job:null,
    // Why this account may not buy the coin now, or null.
    no:mint=>resting.get(mint)>now()?'its price offer was not good a moment ago':people(mint)<TRADERS?'fewer than '+TRADERS+' different traders':null,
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
// Both accounts from the moment the test began.
export function wideView(state){
  const w=state.wide;if(!w)return null;
  rollover(state.paper);rollover(w.book);
  const a=stats(state.paper,w.since,PAPER),b=stats(w.book,w.since,WIDE),na=a.pct.length,nb=b.pct.length;
  let say=`Too early to say which is better: ${na} of ${GOAL} finished trades with your rules, ${nb} of ${GOAL} with the new rules.`;
  if(na>=GOAL&&nb>=GOAL){
    say=better(a.pct,b.pct,'The new rules')+(b.row.net>0?' They made a profit so far.':' They made no profit so far.');
  }
  return {since:w.since,goal:GOAL,now:a.row,next:b.row,say,
    rules:{now:text(PAPER),next:text(WIDE)+' · '+TRADERS+' different traders'},
    rows:b.list.slice(-5).reverse().map(t=>({mint:t.mint,out:t.out,pct:r2(t.pct),net:r2(t.net),why:t.why}))};
}
const text=r=>'$'+r.capMin/1000+'k to $'+r.capMax/1000+'k · sell at +'+r.takeProfitPct+'% or -'+r.stopLossPct+'%';
