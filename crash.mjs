// Volume crash: practice bets on a futures market (Hyperliquid's public prices) that a coin goes on falling after an hour in which it fell 3% or
// more while 20 times its usual amount was traded. On past Binance prices this made +0.5% to +0.7% a bet, but only when the bet was made in the first
// minute after that hour; five minutes later nothing was left (JOURNAL.md, test 58). Price files cannot show what a bot really gets in those seconds,
// so this practice finds out: it looks every 5 seconds and bets the moment the hour has closed. Another market than the test's, so it is a new test.
// Paper only: it reads prices and books what the bet would have paid. Nothing is signed or sent, and it holds no account anywhere.
import {sure} from './luck.mjs';
import {PRACTICE_USD} from './bigrules.mjs';
import {perpList} from './falls.mjs';

const HOUR=3600000;
// A tenth of the account a bet, never more in bets than the account holds. Out at 10% down, at 5% up, or after 3 days. Costs 0.2% there and back, and
// the funding the market says each hour. The coin needs $1M traded in a day (the test asked for $5M on Binance; on this market only 17 coins have that, 38 have $1M) and 8 days of prices. A look later than a minute after the hour is too late.
export const CRASH=Object.freeze({start:PRACTICE_USD,part:.1,times:20,down:.03,take:.1,stop:.05,holdMs:72*HOUR,fee:.002,minVol:1e6,ageH:192,usualH:168,lateMs:60000,perHour:5,goneMs:6*HOUR,need:100});
// ask(url, options) = the JSON answer. Only the public price list and the hours of a coin are asked.
export function crashSources(ask){
  const post=body=>ask('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  return {
    // Every coin: its price now, its funding for an hour, the dollars traded in a day.
    mids:async()=>perpList(await post({type:'metaAndAssetCtxs'})),
    // The hours of a coin: [start, open, high, low, close, traded].
    hours:async(coin,from,to)=>{const d=await post({type:'candleSnapshot',req:{coin,interval:'1h',startTime:from,endTime:to}});
      return (Array.isArray(d)?d:[]).map(r=>[r?.t,r?.o,r?.h,r?.l,r?.c,r?.v].map(Number)).filter(r=>r.every(Number.isFinite)).sort((a,b)=>a[0]-b[0]);}
  };
}
export function createCrash({state,mids,hours,rule=CRASH,now=Date.now,on=()=>true,save=()=>{}}){
  let busy=false,snap=null; // snap = the prices at the first look of an hour. Not saved: after a restart that hour makes no bet
  const worth=(b,price)=>b.stake*(1-price/b.entry)-b.stake*rule.fee+b.funding;
  function close(B,b,price,out,why){
    const net=worth(b,price),pct=net/b.stake*100;B.open.splice(B.open.indexOf(b),1);B.n++;B.net+=net;if(net>0)B.wins++;B.pcts.push(pct);if(B.pcts.length>500)B.pcts.shift();
    B.done.unshift({coin:b.coin,at:b.at,out,why,late:b.late,entry:b.entry,exit:price,net,pct});B.done.length=Math.min(B.done.length,50);
  }
  // What it missed while it was off, from the candles: the bet ends where the stop or the target was first hit (the stop first when one hour holds both),
  // or at its 3 days when those ran out over an hour ago. The hour it went off in and the hour still running count for the stop only. It watched every
  // 5 seconds before, so a price over the stop there came after; only in the hour of the bet can a price of its first seconds count (on the safe side).
  // Funding is counted up to that hour.
  function replay(B,b,rows,funding,t){
    const end=b.at+rule.holdMs,from=Math.floor(b.seenAt/HOUR)*HOUR;
    for(const [at,open,high,low] of rows){
      if(at<from||at>=t)continue;if(at>=end)break;
      const stop=b.entry*(1+rule.stop),take=b.entry*(1-rule.take);let price,why,out=Math.min(at+HOUR,t);
      if(at+HOUR>end){if(t-end<=HOUR)break;price=open;out=at;why=rule.holdMs/24/HOUR+' days were up';} // its last hour: the price as it ran out
      else if(high>=stop){price=Math.max(open,stop);why='the price rose '+((price/b.entry-1)*100).toFixed(1)+'%';}
      else if(low<=take&&at>from&&at+HOUR<=t){price=take;why='the price fell '+rule.take*100+'%';}
      else continue;
      for(;b.paid+HOUR<=out;b.paid+=HOUR)b.funding+=b.stake*funding;
      close(B,b,price,out,why);return true;
    }
    return false;
  }
  async function round(){
    const t=now(),h=Math.floor(t/HOUR)*HOUR,first=snap?.hour!==h,had=state.crash;
    if(had&&!had.open.length&&!first)return; // nothing to watch until the next hour
    const m=await mids();if(!on()||!m.size)return;
    const B=state.crash??={since:t,open:[],done:[],pcts:[],n:0,wins:0,net:0,missed:0,skipped:0,hour:0};
    for(const b of [...B.open]){
      const q=m.get(b.coin);
      if(!q){if(t-b.seenAt>=rule.goneMs)close(B,b,b.price,t,'it has no price any more');continue;}
      if(t-b.seenAt>HOUR){ // it was off: read what it missed before judging today's price
        if(t<(b.tryAt??0))continue;
        let rows=null;try{rows=await hours(b.coin,Math.floor(b.seenAt/HOUR)*HOUR,t);}
        catch{b.tries=(b.tries??0)+1;b.tryAt=t+2*60000;if(b.tries<5)continue;} // no candles after 5 tries over 8 minutes: today's price (on the safe side)
        if(rows){delete b.tries;delete b.tryAt;}
        if(rows&&replay(B,b,rows,q.funding,t))continue;
      }
      for(;b.paid+HOUR<=h;b.paid+=HOUR)b.funding+=b.stake*q.funding; // a bet on a fall is paid the funding when it is above 0
      b.price=q.price;b.seenAt=t;
      if(q.price>=b.entry*(1+rule.stop))close(B,b,q.price,t,'the price rose '+((q.price/b.entry-1)*100).toFixed(1)+'%');
      else if(q.price<=b.entry*(1-rule.take))close(B,b,b.entry*(1-rule.take),t,'the price fell '+rule.take*100+'%');
      else if(t-b.at>=rule.holdMs)close(B,b,q.price,t,rule.holdMs/24/HOUR+' days were up');
    }
    if(first){
      const was=snap;snap={hour:h,px:new Map([...m].map(([c,q])=>[c,q.price]))};
      if(B.hour<h){
        B.hour=h;
        if(was?.hour!==h-HOUR||t-h>rule.lateMs)B.missed++; // it did not see that hour open, or it comes too late
        else await bets(B,m,was.px,h);
      }
    }
    save();
  }
  // The coins that fell in the hour that just closed, the deepest first. The candles must confirm it before a bet.
  async function bets(B,m,open,h){
    const move=c=>m.get(c).price/open.get(c)-1;
    const fell=[...m.keys()].filter(c=>open.get(c)>0&&move(c)<=-rule.down&&m.get(c).vol>=rule.minVol&&!B.open.some(b=>b.coin===c)).sort((a,b)=>move(a)-move(b)).slice(0,rule.perHour);
    for(const coin of fell){
      let rows;try{rows=await hours(coin,h-(rule.ageH+2)*HOUR,h);}catch{continue;}
      if(!on())return;
      const bar=rows.find(r=>r[0]===h-HOUR);if(!bar||!(rows[0][0]<=h-rule.ageH*HOUR))continue;
      const usual=rows.filter(r=>r[0]>=h-(rule.usualH+1)*HOUR&&r[0]<h-HOUR).reduce((n,r)=>n+r[5],0)/rule.usualH;
      if(!(usual>0&&bar[5]>=rule.times*usual&&bar[4]/bar[1]-1<=-rule.down))continue;
      const entry=(await mids().catch(()=>null))?.get(coin)?.price;if(!(entry>0)||!on())continue; // the price of this very moment, after the questions
      const account=rule.start+B.net,stake=account*rule.part,at=now();
      if(!(stake>0)||B.open.reduce((n,b)=>n+b.stake,0)+stake>account+1e-9){B.skipped++;continue;}
      B.open.push({coin,at,entry,price:entry,seenAt:at,stake,funding:0,paid:h,late:Math.round((at-h)/1000),times:Math.round(bar[5]/usual)});
    }
  }
  return {
    // Every 5 seconds. A market that does not answer only makes it wait.
    async tick(){if(busy||!on())return;busy=true;try{await round();}catch{/* the next look tries again */}finally{busy=false;}}
  };
}
// For the page. Money in dollars, pct in percent of the bet, late in seconds after the hour.
export function crashView(state,running,rule=CRASH){
  const B=state.crash;if(!B)return null;
  const mean=l=>l.length?l.reduce((a,b)=>a+b,0)/l.length:null,avg=mean(B.pcts),avgWo3=mean([...B.pcts].sort((a,b)=>b-a).slice(3)),late=mean(B.done.map(d=>d.late).filter(Number.isFinite));
  return {since:B.since,account:rule.start+B.net,stake:(rule.start+B.net)*rule.part,running:!!running,n:B.n,wins:B.wins,net:B.net,avg,avgWo3,need:rule.need,missed:B.missed,skipped:B.skipped,late:late===null?null:Math.round(late),
    sure:sure(B.pcts),verdict:B.n<rule.need?'too few':avg>0&&avgWo3>0?'passing':'failing',
    open:B.open.map(b=>{const net=b.stake*(1-b.price/b.entry)-b.stake*rule.fee+b.funding;return {coin:b.coin,at:b.at,late:b.late,net,pct:net/b.stake*100};}),
    done:B.done.slice(0,10).map(d=>({coin:d.coin,at:d.at,out:d.out,why:d.why,late:d.late,net:d.net,pct:d.pct}))};
}
