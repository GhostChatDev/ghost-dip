// The desk's value over time, and what GET /portfolio returns. Pure code: no network, no wallet.
// Every number comes from the saved books and the prices the worker saw. A value that is not known is null.
import {WIDE} from './bigrules.mjs';
import {RULES} from './strategy.mjs';
import {heldOf,inPairs} from './held.mjs';

export const MAX_POINTS=5000,VIEW_POINTS=300;
const MIN=60000,HOUR=3600000,DAY=86400000;
const RANGES={'1h':HOUR,'1d':DAY,'1w':7*DAY,'1m':30*DAY,all:Infinity};
export const isRange=r=>Object.hasOwn(RANGES,r);
const num=Number.isFinite;
const round=n=>num(n)?Number(n.toFixed(6)):null;
const key=p=>p?p.mint+':'+p.time:'';

// The paper account's starting money. An account that began with the old $55 gets the difference once: in every paper book, and in the
// saved value line too, so money paid in never looks like profit. Trades, profit and the real-money gate do not change.
export function paperMoney(state,usd,old=55){
  const start=b=>b.cash+heldOf(b).reduce((n,p)=>n+p.cost,0)-closed(b.log,f=>f.price*f.qty+f.fee,f=>f.price*f.qty-f.fee).reduce((a,t)=>a+t.net,0);
  if(Math.abs(start(state.paper)-old)>0.01||!(usd>old&&Number.isFinite(usd)))return false; // only ever paid in: a badly typed setting changes nothing
  const add=usd-old;
  for(const b of [state.paper,state.rules,state.wide?.book,...Object.values(state.tests?.books??{})])if(b){b.cash+=add;if(Number.isFinite(b.startCash))b.startCash+=add;}
  for(const p of state.history??[]){p.cash=round(p.cash+add);p.total=round(p.total+add);}
  return true;
}
// Keeps the last price seen for the open position of one book, so a restart still values it.
function mark(state,name,pos,price,now){
  const marks=state.marks??(state.marks={});
  if(pos&&num(price)&&price>0)marks[name]={mint:pos.mint,price,at:now};
  return pos&&marks[name]?.mint===pos.mint?marks[name].price:null;
}

// The second and third coin of the paper book: their last prices are kept by coin. Returns what those coins are worth.
function markMore(state,prices,now){
  const old=state.marks?.more??{},more={};let value=0;
  for(const p of state.paper.more??[]){
    const price=num(prices[p.mint])&&prices[p.mint]>0?prices[p.mint]:null;
    const m=price?{price,at:now}:old[p.mint]??(state.marks?.paper?.mint===p.mint?state.marks.paper:null);
    if(m)more[p.mint]={price:m.price,at:m.at};
    value+=p.qty*(m?.price??p.price);
  }
  if(Object.keys(more).length)(state.marks??={}).more=more;else if(state.marks)delete state.marks.more;
  return value;
}
// Adds a point: once a minute while running, and at every open and close. Returns true when a point was added.
export function record(state,{now=Date.now(),running=false,price=null,prices={},botOn=false,botUsdc=null,botPrice=null}={}){
  const pos=state.paper.pos,last=state.history?.at(-1);
  // A coin that moved up to the first place brings its own last price along.
  const own=price??(pos&&state.marks?.paper?.mint!==pos.mint?state.marks?.more?.[pos.mint]?.price:null)??null;
  const known=mark(state,'paper',pos,own,now),rest=markMore(state,prices,now);
  mark(state,'bot',state.bot?.pos,botPrice,now);
  const held=heldOf(state.paper).map(key).join(',')+'|'+key(state.bot?.pos),traded=held!==(state.held??'|');
  if(!traded&&!(running&&(!last||now-last.t>=MIN)))return false;
  state.held=held;
  // With no price seen since the buy, the last known price is the price paid.
  const value=(pos?pos.qty*(known??pos.price):0)+rest;
  const point={t:now,cash:round(state.paper.cash),pos:round(value),total:round(state.paper.cash+value)};
  if(botOn&&num(botUsdc))point.bot=round(botUsdc);
  state.history=thin([...(state.history??[]),point],now);
  return true;
}

// Every point of the last 2 days; before that the last point of each hour; never more than MAX_POINTS.
function thin(list,now){
  const from=now-2*DAY;
  const kept=list.filter((p,i)=>p.t>=from||!(list[i+1]?.t<from&&Math.floor(list[i+1].t/HOUR)===Math.floor(p.t/HOUR)));
  return kept.length>MAX_POINTS?[kept[0],...kept.slice(1-MAX_POINTS)]:kept; // the first point stays: "all" starts there
}

// At most `max` points, evenly spread over the time, the first and the last always kept.
function sample(list,max){
  if(list.length<=max)return list;
  const from=list[0].t,step=(list.at(-1).t-from)/(max-1),out=[list[0]];let i=0;
  for(let k=1;k<max;k++){
    const at=from+k*step;while(i<list.length-1&&Math.abs(list[i+1].t-at)<=Math.abs(list[i].t-at))i++;
    if(out.at(-1)!==list[i])out.push(list[i]);
  }
  if(out.at(-1)!==list.at(-1))out.push(list.at(-1));
  return out;
}

// The numbers of one line. High, low and drawdown use every point, not just the ones sent to the page.
function line(all){
  let high=null,low=null,peak=0,down=0;
  for(const {total} of all){
    high=high===null?total:Math.max(high,total);low=low===null?total:Math.min(low,total);
    peak=Math.max(peak,total);if(peak>0)down=Math.max(down,(peak-total)/peak*100);
  }
  const start=all[0]?.total??null,end=all.at(-1)?.total??null,change=all.length?round(end-start):null;
  return {points:sample(all,VIEW_POINTS),start,now:end,change,changePct:change!==null&&start>0?round(change/start*100):null,
    high,low,maxDrawdownPct:all.length?round(down):null};
}

function position(pos,price,unrealized,rules=RULES){
  if(!pos)return null;
  return {coin:pos.mint,entry:pos.price,size:round(pos.cost),
    // After TP1 (half sold) the stop is the price paid, and the next target is TP2.
    stop:round(pos.half?pos.price:pos.price*(100-rules.stopLossPct)/100),takeProfit:round(pos.price*(100+(pos.half&&rules.tp2Pct?rules.tp2Pct:rules.takeProfitPct))/100),
    unrealized:num(price)?round(unrealized(price)):null};
}

// Closed trades from a book's log (long only). `cost` and `back` say what a buy paid and what a sell returned.
function closed(log,cost,back){
  const out=[];let buy=null;
  for(const f of inPairs(log)){
    if(f.side==='buy'){buy=f;continue;}
    if(!buy)continue;
    out.push({coin:f.mint,side:'long',entry:buy.price,exit:f.price,net:round(back(f)-cost(buy)),reason:f.reason??null,time:f.time});
    buy=null;
  }
  return out;
}

function stats(trades,aiCost){
  const nets=trades.map(t=>t.net),wins=nets.filter(n=>n>0).length,losses=nets.filter(n=>n<0).length;
  const net=round(nets.reduce((a,n)=>a+n,0));
  return {trades:trades.length,wins,losses,winRate:trades.length?round(wins/trades.length*100):null,net,
    aiCost:round(aiCost),netAfterAi:round(net-aiCost),
    best:nets.length?Math.max(...nets):null,worst:nets.length?Math.min(...nets):null};
}

// owner=true only for the owner's wallet session: then the bot wallet's own numbers are added under `bot`.
export function portfolioView(state,range='all',{now=Date.now(),owner=false}={}){
  const from=now-RANGES[range],inRange=(state.history??[]).filter(p=>p.t>=from);
  const at=(name,pos)=>pos&&state.marks?.[name]?.mint===pos.mint?state.marks[name].price:null;
  const view=(points,pos,price,unrealized,trades,aiCost,rules)=>({...line(points),position:position(pos,price,unrealized,rules),
    trades:trades.slice(-50).reverse(),stats:stats(trades,aiCost)});
  const b=state.paper;
  const out={range,...view(inRange.map(p=>({t:p.t,total:p.total})),b.pos,at('paper',b.pos),
    // The same estimate the desk shows for an open paper position: sold now, after slippage and fees.
    q=>q*b.pos.qty*0.99*0.9775-0.02-b.pos.cost,
    closed(b.log,f=>f.price*f.qty+f.fee,f=>f.price*f.qty-f.fee),state.ai?.total??((state.ai?.log??[]).some(x=>Number.isFinite(x?.cost))?Number((state.ai.log).reduce((n,x)=>n+(Number.isFinite(x?.cost)&&x.cost>=0?x.cost:0),0).toFixed(6)):state.ai?.spent??0),WIDE)};
  // Every coin the paper book holds (`position` is the first of them).
  out.positions=heldOf(b).map(p=>position(p,p===b.pos?at('paper',p):state.marks?.more?.[p.mint]?.price??null,q=>q*p.qty*0.99*0.9775-0.02-p.cost,WIDE));
  if(owner&&state.bot){
    const bot=state.bot;
    out.bot=view(inRange.filter(p=>num(p.bot)).map(p=>({t:p.t,total:p.bot})),bot.pos,at('bot',bot.pos),
      q=>q*bot.pos.qty-bot.pos.cost,closed(bot.log,f=>f.usdc,f=>f.usdc),0);
  }
  return out;
}
