// New coins: practice bets that a coin falls 30 days after it was first listed as a future, with the owner's two targets (TP1 and TP2, 2026-12-26).
// Of all rules tested that day it did best on two years of prices it was not picked on: 73% won, 1.24% a bet after costs, the worst one lost half
// of what was put in. A second check called it a weak lead (JOURNAL.md, tests 44 and 46). Not a sure win.
// It reads the public files the rule was tested on: every hour of a day, there the next morning. So it runs a day behind; the rule is fixed, so the
// result is the same, and a stop loses nothing. (Hyperliquid, which the other fall bets read, lists only a few new coins a year.)
// Paper only: nothing is signed or sent, and it holds no account anywhere.
import {sure} from './luck.mjs';
import {inflateRawSync} from 'node:zlib';
import {SOL_USD,PRACTICE_USD} from './bigrules.mjs';

const HOUR=3600000,DAY=24*HOUR,dayOf=t=>Math.floor(t/DAY)*DAY;
// 30 days after its first hour a coin is looked at once: when its last price is lower than 3 hours after that first hour, and $1M was traded in the
// 24 hours before, the bet begins at the open of the next hour. TP1: half is taken at 5% down, then the stop of the rest is the price it began with.
// TP2: the rest at 20% down. Before TP1 it gives up at 50% up. All of it ends after 3 days. The worst comes first when one hour holds both.
// Costs: 0.1%, $0.06 for three orders, and 0.04% funding, the average of the test. from = the first day after the data of the test.
export const NEWC={stake:SOL_USD,slots:5,ageH:720,baseH:3,tp1:.05,tp2:.2,stop:.5,holdH:72,goneH:48,waitD:4,fee:.001,funding:.0004,fixed:.06,minVol:1e6,need:30,
  from:Date.UTC(2026,11,1),perTick:40,gapMs:100,againMs:10*60000,settleMs:15*60000};
// The owner's choice of 27 December 2026: 2 times leverage, with a tenth of the account as its own money (margin) in each bet. A bet can lose its margin
// and no more: the exchange closes it when the price is 49% up (1/leverage less 1%). Test 59: at 10 times a quarter of the bets ended that way.
export const NEWC2=Object.freeze({...NEWC,lev:2,margin:.1,start:PRACTICE_USD});
const STORE='https://s3-ap-northeast-1.amazonaws.com/data.binance.vision',DIR='data/futures/um/daily/klines/',CLOCK='BTCUSDT'; // when its file is there, the day is there
export const bytes=async u=>{const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(15000)});if(r.status===404)return null;if(!r.ok)throw Error('HTTP '+r.status);return Buffer.from(await r.arrayBuffer());};
// The text of the one file in a ZIP archive.
export function unzip(b){
  const end=b.lastIndexOf(Buffer.from([0x50,0x4b,5,6]));if(end<0)throw Error('not a zip file');
  const row=b.readUInt32LE(end+16),at=b.readUInt32LE(row+42),from=at+30+b.readUInt16LE(at+26)+b.readUInt16LE(at+28),data=b.subarray(from,from+b.readUInt32LE(row+20));
  return (b.readUInt16LE(row+10)?inflateRawSync(data,{maxOutputLength:1e6}):data).toString();
}
// ask(url) = the bytes, or null when there is no such file.
export const dayFiles=(ask=bytes)=>({
  // Every coin priced in USDT that is or was listed.
  async names(){
    const out=new Set();let next='';
    do{const x=String(await ask(STORE+'?delimiter=/&prefix='+DIR+(next&&'&marker='+encodeURIComponent(next))));
      for(const [,s] of x.matchAll(/<Prefix>data\/futures\/um\/daily\/klines\/([^/<]+)\/<\/Prefix>/g))if(s.endsWith('USDT'))out.add(s); // not the ones with an end date, such as BTCUSDT_261225
      next=x.match(/<NextMarker>([^<]+)<\/NextMarker>/)?.[1]??'';
    }while(next);
    return [...out];
  },
  // The first day it was listed, or null.
  async first(c){const d=String(await ask(STORE+'?prefix='+DIR+encodeURIComponent(c)+'/1h/&max-keys=2')).match(/-1h-(\d{4}-\d\d-\d\d)\.zip<\/Key>/)?.[1];return d?Date.parse(d):null;},
  // The hours of one day: [start, open, high, low, close, dollars traded], or null when there is no file, or none that can be read.
  async day(c,d){
    const s=encodeURIComponent(c),b=await ask(STORE+'/'+DIR+s+'/1h/'+s+'-1h-'+new Date(d).toISOString().slice(0,10)+'.zip');
    let text='';try{if(b)text=unzip(b);}catch{/* a broken file: as good as none */}
    const rows=text.split('\n').map(l=>{const x=l.split(',').map(Number);return [x[0],x[1],x[2],x[3],x[4],x[7]];}).filter(r=>r.every(Number.isFinite));return rows.length?rows:null;
  }
});

export function createNewCoins({state,names,first,day,rule=NEWC,now=Date.now,on=()=>true,save=()=>{},wait=ms=>new Promise(r=>setTimeout(r,ms)),pick=Math.random}){
  let busy=false,askAt=0,ready=null,list=[],listedAt=0,todo=[],failed={};
  [names,first,day]=[names,first,day].map(f=>async(...a)=>{if(!on())throw Error('stopped');return f(...a);}); // once the bot is stopped it asks nothing more
  // One bet through the hours of a day. Gives how it ended, or null while it is still open.
  function run(b,rows,until){
    const p=b.entry,down=x=>1-x/p,hit=(moved,line)=>moved>=line-1e-9; // 80 is exactly 20% under 100; without the 1e-9 a rounding error says it is not
    for(;b.next<until;b.next+=HOUR){
      const r=rows.get(b.next),out=b.next+HOUR;
      // An hour without a price: a hole in the files (on two days of 2025 and 2026 some coins had none), or the coin was taken off the market.
      if(!r){b.gone??=b.next;if(out-b.gone<rule.goneH*HOUR)continue;return {price:b.price,out:b.gone,why:'it was taken off the market'};}
      delete b.gone;
      const [,open,high,low,close]=r,shut=b.margin>0&&1/rule.lev-.01<rule.stop,stop=b.half?0:shut?1/rule.lev-.01:rule.stop,two=hit(down(low),rule.tp2);
      if(b.next-b.at>=rule.holdH*HOUR)return {price:open,out:b.next,why:TIME(b)}; // its end fell in a hole
      b.price=close;
      if(hit(-down(high),stop)){const price=Math.max(open,p*(1+stop));return {price,out,why:b.half?BACK:(shut?'the exchange closed it: ':'')+'the price rose '+Math.round(-down(price)*100)+'%',...(shut&&!b.half?{shut:true}:{})};}
      if(two){const why=(b.half?'TP2':'TP1 and TP2')+': the price fell '+rule.tp2*100+'%';b.half=true;return {price:p*(1-rule.tp2),out,why,two};}
      if(!b.half&&hit(down(low),rule.tp1)){b.half=true;if(close>=p)return {price:p,out,why:BACK};}
      if(out-b.at>=rule.holdH*HOUR)return {price:close,out,why:TIME(b)};
    }
    return null;
  }
  const BACK='TP1 was taken, then it was back at the price it began with',TIME=b=>rule.holdH/24+' days were up'+(b.half?' after TP1':'');
  // Reads all it needs of one day first, then books it in one go: an answer that fails changes nothing, and the day is read again.
  async function readDay(B,D){
    const files=new Map(),get=async(c,d)=>{const k=c+d;if(!files.has(k)){files.set(k,new Map((await day(c,d)??[]).map(r=>[r[0],r])));await wait(rule.gapMs);}return files.get(k);};
    // A coin at the start of hour e: its last price, the dollars traded in the 24 hours before, and the price that hour opens at.
    const market=async(c,e)=>{const d=dayOf(e),was=await get(c,d-DAY),is=await get(c,d),at=t=>is.get(t)??was.get(t);let usd=0;for(let t=e-DAY;t<e;t+=HOUR)usd+=at(t)?.[5]??0;return {last:at(e-HOUR)?.[4],open:at(e)?.[1],usd};};
    // A file that is not there may still come (in 2026 ten of 270,000 came two days late): the day waits for it, until 4 days after that day began.
    const sure=async(c,d)=>{if(!(await get(c,d)).size&&now()-d<rule.waitD*DAY){askAt=now()+rule.againMs;throw Error('not there yet');}};
    for(const b of [...B.open,...B.side])await sure(b.coin,D);
    const due=[],age=rule.ageH*HOUR;
    for(const [coin,n] of Object.entries(B.first)){
      if(n*DAY!==D-age&&n*DAY!==D-age-DAY)continue; // listed 30 days ago, or in the last hour of the day before that
      const t0=(await get(coin,n*DAY)).keys().next().value,e=t0+age+HOUR,b=t0+rule.baseH*HOUR;if(dayOf(e)!==D)continue;
      await sure(coin,D-DAY);await sure(coin,D);
      const base=(await get(coin,dayOf(b))).get(b)?.[4],m=await market(coin,e);
      if(!(m.last<base&&m.usd>=rule.minVol&&m.open>0))continue;
      // Its twin, to compare: any other coin that trades enough, from the same hour on, sold by the same rules.
      let twin=null;
      for(let i=0;!twin&&i<8;i++){
        const c=list[Math.floor(pick()*list.length)];if(!c||c===coin||[...B.open,...B.side].some(x=>x.coin===c))continue;
        const q=await market(c,e);if(q.usd>=rule.minVol&&q.open>0)twin={coin:c,entry:q.open};
      }
      due.push({e,bet:{coin,entry:m.open},twin});
    }
    const ended=[]; // when the bets that ended today gave their place back
    const go=(b,into)=>{
      const had=b.half,end=run(b,files.get(b.coin+D),D+DAY),mine=into===B.open;if(mine&&!had&&b.half)B.tp1++;
      if(!end)return;
      const net=end.shut?-b.margin:worth(b,end.price,rule),pct=net/b.stake*100;into.splice(into.indexOf(b),1);
      if(!mine){B.other.n++;B.other.sum+=pct;return;} // the twin: no money in it
      ended.push(end.out);B.n++;B.net+=net;if(net>0)B.wins++;if(end.two)B.tp2++;B.pcts.push(pct);if(B.pcts.length>500)B.pcts.shift();
      B.done.unshift({coin:b.coin,at:b.at,out:end.out,why:end.why,half:b.half,entry:b.entry,exit:end.price,net,pct});B.done.length=Math.min(B.done.length,50);
    };
    for(const b of [...B.open])go(b,B.open);
    for(const b of [...B.side])go(b,B.side);
    for(const q of due.sort((a,b)=>a.e-b.e||(a.bet.coin<b.bet.coin?-1:1))){
      if(B.open.length+ended.filter(t=>t>q.e).length>=rule.slots)continue; // no place free in that hour
      for(const [into,x] of [[B.open,q.bet],[B.side,q.twin]])if(x){const own=rule.lev?(rule.start+B.net)*rule.margin:0,b={...x,at:q.e,next:q.e,price:x.entry,stake:rule.lev?own*rule.lev:rule.stake,...(rule.lev?{margin:own}:{}),half:false};into.push(b);go(b,into);}
    }
    B.day=D+DAY;
  }
  async function round(){
    const B=state.newcoins??={since:rule.from,day:rule.from,first:{},open:[],side:[],done:[],pcts:[],n:0,wins:0,net:0,tp1:0,tp2:0,other:{n:0,sum:0}},t=now();
    if(t<B.day+DAY||t<askAt)return;
    const old=t-B.day>=rule.waitD*DAY;
    if(ready?.day!==B.day){if(!await day(CLOCK,B.day)&&!old){askAt=t+rule.againMs;return;}ready={day:B.day,at:t};}
    if(!old&&t-ready.at<rule.settleMs)return; // the files of a day arrive within a few minutes of each other
    if(!list.length||t-listedAt>DAY/2){
      const l=await names();if(l.length){list=l;failed={};todo=l.filter(c=>!(B.first[c]*DAY<=B.day-7*DAY));}else if(!list.length)return; // a list without a single coin is no answer
      // A coin is asked again until it is a week old: the file of its very first day may have come late.
      listedAt=t;
    }
    for(let i=0;i<rule.perTick&&todo.length;i++){
      const c=todo[0];let d;
      try{d=await first(c);}catch(e){
        // One coin that keeps failing must not hold up the day: after 3 tries it is set aside until the list is read again, but only when the site
        // still answers for Bitcoin. When it answers nothing, first(CLOCK) fails too and nothing is set aside.
        if((failed[c]=(failed[c]??0)+1)<3)throw e; // tried again next minute, in the same order
        await first(CLOCK);todo.shift();await wait(rule.gapMs);continue;
      }
      todo.shift();if(d!==null)B.first[c]=d/DAY;await wait(rule.gapMs);
    }
    if(!todo.length)await readDay(B,B.day);
    save();
  }
  return {
    // Once a minute; one day at a time. A site that does not answer only makes it wait.
    async tick(){if(busy||!on())return;busy=true;try{await round();}catch{/* the next minute tries again */}finally{busy=false;}}
  };
}
// What a bet has made at this price, in dollars, after all costs. After TP1 half of it was taken at that target.
const worth=(b,price,rule)=>Math.max(b.margin>0?-b.margin:-Infinity,(b.half?b.stake/2*(rule.tp1+1-price/b.entry):b.stake*(1-price/b.entry))-b.stake*(rule.fee+rule.funding)-rule.fixed);
// For the page. Money in dollars, pct in percent of the bet. day = the last day it has read.
export function newCoinsView(state,running,rule=NEWC){
  const B=state.newcoins;if(!B)return null;
  const mean=l=>l.length?l.reduce((a,b)=>a+b,0)/l.length:null,avg=mean(B.pcts),avgWo3=mean([...B.pcts].sort((a,b)=>b-a).slice(3)),other=B.other.n?B.other.sum/B.other.n:null,name=c=>c.replace(/USDT$/,'');
  return {since:B.since,stake:rule.lev?(rule.start+B.net)*rule.margin*rule.lev:rule.stake,lev:rule.lev??1,running:!!running,day:B.day>B.since?B.day-DAY:null,coins:Object.keys(B.first).length,n:B.n,wins:B.wins,net:B.net,tp1:B.tp1,tp2:B.tp2,avg,avgWo3,other,need:rule.need,
    sure:sure(B.pcts),verdict:B.n<rule.need?'too few':avgWo3>0&&avg>(other??0)?'passing':'failing',
    next:Object.entries(B.first).map(([c,n])=>({coin:name(c),at:n*DAY+rule.ageH*HOUR})).filter(x=>x.at>=B.day).sort((a,b)=>a.at-b.at).slice(0,3),
    open:B.open.map(b=>{const net=worth(b,b.price,rule);return {coin:name(b.coin),at:b.at,half:b.half,net,pct:net/b.stake*100};}),
    done:B.done.slice(0,10).map(d=>({coin:name(d.coin),at:d.at,out:d.out,why:d.why,half:d.half,net:d.net,pct:d.pct}))};
}
