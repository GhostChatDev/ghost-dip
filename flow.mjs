// Buyers' week ("FLOW"), on trial as practice. Each day the 100 most traded futures are sorted by how much of their last 7 days of trading was buyers
// taking the price; the practice bets on a rise of the top fifth and on a fall of the bottom fifth, about the same money each way. On past prices (JOURNAL.md
// test 60) it made money over 2021 to 2026, but it FAILED the luck check, so this is a test on new days (test 62), not a winner.
// It reads the public files the rule was tested on: a day's file is there the next morning. So it trades at the closing price of the day, with what was
// known the day before. Funding is not counted. Paper only: nothing is signed or sent, and it holds no account anywhere.
import {sure} from './luck.mjs';
import {PRACTICE_USD} from './bigrules.mjs';
import {bytes,unzip,dayFiles} from './newcoins.mjs';

const DAY=86400000,STORE='https://s3-ap-northeast-1.amazonaws.com/data.binance.vision/data/futures/um/',CLOCK='BTCUSDT';
// The tested settings. 7 books, one for each weekday, are netted into one account, and no change under $10 is made: smaller orders cannot be placed.
export const FLOW=Object.freeze({start:PRACTICE_USD,size:100,fifth:5,share:7,swing:30,age:60,cap:.1,fee:.001,minUsd:10,from:Date.UTC(2026,11,1),need:180,least:40,
  waitD:4,settleMs:15*60000,againMs:10*60000,perTick:300,batch:10,gapMs:100});
const OUT=new Set(['USDCUSDT','BUSDUSDT','TUSDUSDT','FDUSDUSDT','USDPUSDT','BTCDOMUSDT','DEFIUSDT','BLUEBIRDUSDT','FOOTBALLUSDT']); // not coins: stables and index products

// rows of one file: [day number, closing price, dollars traded, dollars bought by takers], or null when there is no file or none that can be read.
export const flowFiles=(ask=bytes)=>{
  const read=async path=>{
    const b=await ask(STORE+path);let text='';try{if(b)text=unzip(b);}catch{/* a broken file: as good as none */}
    const rows=text.split('\n').map(l=>{const x=l.split(',').map(Number);return [Math.floor(x[0]/DAY),x[4],x[7],x[10]];}).filter(r=>r.every(Number.isFinite));return rows.length?rows:null;
  };
  return {names:dayFiles(ask).names,
    day:(c,d)=>{const s=encodeURIComponent(c);return read('daily/klines/'+s+'/1d/'+s+'-1d-'+new Date(d*DAY).toISOString().slice(0,10)+'.zip');},
    month:(c,m)=>{const s=encodeURIComponent(c);return read('monthly/klines/'+s+'/1d/'+s+'-1d-'+m+'.zip');}};
};

const sum=a=>a.reduce((n,v)=>n+v,0);
// Half the account, shared by 1/swing; no coin above the cap.
function side(iv,cap){
  const all=sum(iv);let w=iv.map(v=>v/all*.5);
  for(let n=0;n<20;n++){
    const over=w.map(v=>v>cap);if(!over.some(Boolean)||over.every(Boolean))break;
    const spare=sum(w.filter((v,i)=>over[i]).map(v=>v-cap));w=w.map((v,i)=>over[i]?cap:v);
    const free=sum(w.filter(v=>v<cap));w=w.map(v=>v<cap?v+spare*v/free:v);
  }
  return w.map(v=>Math.min(v,cap));
}
// The weights to hold from the close of day d, made from the days before d only. Above 0 = a bet on a rise. coins = {name:{f: first day, h: rows}}.
export function target(coins,d,rule=FLOW){
  const eligible=[];
  for(const [coin,c] of Object.entries(coins)){
    if(OUT.has(coin)||!(c.f<=d-rule.age))continue;
    const at=new Map(c.h.map(r=>[r[0],r]));
    if(!(at.get(d-1)?.[2]>0)||!at.get(d))continue; // traded the day before, and there is a price to trade at
    let usd=0;for(let x=d-rule.swing;x<d;x++)usd+=at.get(x)?.[2]??0;
    eligible.push({coin,at,usd});
  }
  if(eligible.length<rule.least)return {};
  const list=eligible.sort((a,b)=>b.usd-a.usd).slice(0,rule.size).map(({coin,at})=>{
    const moves=[];for(let x=d-rule.swing;x<d;x++){const a=at.get(x-1),b=at.get(x);if(a&&b)moves.push(b[1]/a[1]-1);}
    const mean=sum(moves)/moves.length,swing=Math.sqrt(sum(moves.map(v=>(v-mean)**2))/moves.length);
    let bought=0,traded=0;for(let x=d-rule.share;x<d;x++){const r=at.get(x);if(r){traded+=r[2];bought+=r[3];}}
    return {coin,swing,share:bought/traded};
  }).filter(q=>q.swing>0&&Number.isFinite(q.share)).sort((a,b)=>a.share-b.share);
  const k=Math.floor(list.length/rule.fifth),out={};if(!k)return out;
  for(const [part,sign] of [[list.slice(-k),1],[list.slice(0,k),-1]])side(part.map(q=>1/q.swing),rule.cap).forEach((w,i)=>{out[part[i].coin]=sign*w;});
  return out;
}

// data = its own saved file (it is too big for the bot's state). names(), month(coin,'2026-11') and day(coin,dayNumber) = the public files.
export function createFlow({data,names,month,day,rule=FLOW,now=Date.now,on=()=>true,save=()=>{},wait=ms=>new Promise(r=>setTimeout(r,ms))}){
  let busy=false,askAt=0,seen=null,list=null,listedAt=0; // seen = when the files of the day being read first showed up
  [names,month,day]=[names,month,day].map(f=>async(...a)=>{if(!on())throw Error('stopped');return f(...a);}); // once the bot is stopped it asks nothing more
  const from=rule.from/DAY;
  function keep(coin,rows){
    const c=data.coins[coin],h=new Map((c?.h??[]).map(r=>[r[0],r]));for(const r of rows)h.set(r[0],r);
    const sorted=[...h.values()].sort((a,b)=>a[0]-b[0]);data.coins[coin]={f:Math.min(c?.f??sorted[0][0],sorted[0][0]),h:sorted};
  }
  const fails=new Map();
  // One batch of questions. One that fails is asked again next time; after 3 tries it is given up for now, but only while the store still answers for
  // Bitcoin (a day it surely has): when it answers nothing, that fails too and nothing is given up. -> the ones still to ask
  async function ask(todo,key,one,got){
    const answers=await Promise.all(todo.map(x=>one(x).then(rows=>({x,rows}),()=>({x,failed:true})))),again=[],broken=[];
    for(const {x,rows,failed} of answers){
      if(!failed){fails.delete(key(x));got(x,rows);continue;}
      const n=(fails.get(key(x))??0)+1;fails.set(key(x),n);(n<3?again:broken).push(x);
    }
    if(broken.length){if(!await day(CLOCK,from-1))throw Error('the store does not answer');for(const x of broken){fails.delete(key(x));got(x,null);}}
    await wait(rule.gapMs);return again;
  }
  // The two months before the first day, so that the first day can be sorted.
  async function past(){
    if(!data.past){
      const l=await names();if(!l.length)return;const start=new Date(rule.from);
      const months=[2,1].map(n=>new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()-n)).toISOString().slice(0,7));
      data.past={left:l.flatMap(c=>months.map(m=>[c,m]))};
    }
    for(let n=0;n<rule.perTick&&data.past.left.length;){
      const some=data.past.left.splice(0,rule.batch);n+=some.length;
      let again;try{again=await ask(some,([c,m])=>c+' '+m,([c,m])=>month(c,m),([c],rows)=>{if(rows)keep(c,rows);});}catch(e){data.past.left.unshift(...some);throw e;}
      if(again.length){data.past.left.push(...again);break;} // tried again next minute
    }
    if(!data.past.left.length)data.past=true;
    save();
  }
  // One day, once its files are there: the bets are marked at its closing prices, then moved towards the new sorting.
  function book(D){
    const at=c=>data.coins[c]?.h.find(r=>r[0]===D),before=rule.start+data.net;let pnl=0,cost=0;
    for(const [c,p] of Object.entries(data.pos)){
      const r=at(c);
      if(!r){cost+=rule.fee*Math.abs(p.usd);delete data.pos[c];continue;} // no file for it any more: closed at its last price
      const move=r[1]/p.px-1;pnl+=p.usd*move;p.usd*=1+move;p.px=r[1];
    }
    const t=target(data.coins,D,rule);
    // Nothing to sort (the day after a hole): the weekday's book stays as it was.
    if(!data.books)data.books=Array(7).fill(t);else if(Object.keys(t).length)data.books[D%7]=t;
    const want={};for(const b of data.books)for(const [c,w] of Object.entries(b))want[c]=(want[c]??0)+w/7;
    const size=Math.max(0,before+pnl-cost);
    for(const c of new Set([...Object.keys(data.pos),...Object.keys(want)])){
      const r=at(c),have=data.pos[c]?.usd??0,to=Math.abs(want[c]??0)<1e-12?0:want[c]*size;
      if(!r||(to&&Math.abs(to-have)<rule.minUsd)||(!to&&!have))continue;
      cost+=rule.fee*Math.abs(to-have);
      if(to)data.pos[c]={usd:to,px:r[1]};else delete data.pos[c];
    }
    const made=pnl-cost;data.net+=made;data.days.push([D,made,before>0?made/before:0]);
    for(const x of Object.values(data.coins))x.h=x.h.filter(r=>r[0]>D-rule.swing-3); // the first day it was listed (f) is kept for good
    data.day=D+1;data.none={};
  }
  async function round(){
    data.since??=from;data.day??=from;data.coins??={};data.pos??={};data.days??=[];data.net??=0;data.none??={};
    if(data.past!==true)return past();
    const D=data.day,t=now();
    if(t<(D+1)*DAY||t<askAt)return;
    const late=t>=(D+1+rule.waitD)*DAY; // after 4 days it waits for nothing more
    const has=c=>data.coins[c]?.h.some(r=>r[0]===D);
    if(seen?.day!==D){
      if(!has(CLOCK)){
        let rows=null;try{rows=await day(CLOCK,D);}catch(e){if(!late)throw e;}
        if(rows)keep(CLOCK,rows);
        else{ // no file for Bitcoin: it waits. Only when a later day's is there is this day a hole in the store: passed over, nothing booked
          for(let x=D+1;late&&x<=D+60&&(x+1)*DAY<=t;x++)if(await day(CLOCK,x)){data.day=D+1;data.none={};save();return;}
          askAt=t+rule.againMs;return;
        }
      }
      seen={day:D,at:t};
    }
    if(t<(D+2)*DAY&&t-seen.at<rule.settleMs)return; // the files of a day arrive within a few minutes of each other; an older day is all there
    if(!list||t-listedAt>DAY/2){const l=await names();if(l.length){list=l;listedAt=t;}else if(!list)return;}
    // Every listed coin. A file already read, or found missing, is not asked for again.
    const due=list.filter(c=>!has(c)&&data.none[c]!==D),some=due.slice(0,rule.perTick),again=[];
    for(let i=0;i<some.length;i+=rule.batch)again.push(...await ask(some.slice(i,i+rule.batch),c=>c+' '+D,c=>day(c,D),(c,rows)=>{if(rows)keep(c,rows);else data.none[c]=D;}));
    if(due.length>some.length||again.length){save();return;}
    // For 4 days it waits for the file of every coin it holds, and for all but a few of those that traded the day before (a coin taken off has none).
    const prev=Math.max(...(data.coins[CLOCK]?.h??[]).map(r=>r[0]).filter(x=>x<D)); // the last day before this one that has files
    const traded=Object.keys(data.coins).filter(c=>data.coins[c].h.some(r=>r[0]===prev&&r[2]>0)),missing=traded.filter(c=>!has(c)),held=Object.keys(data.pos).filter(c=>!has(c));
    if(!late&&(held.length||missing.length>traded.length*.02)){for(const c of [...held,...missing])delete data.none[c];askAt=t+rule.againMs;save();return;}
    book(D);save();
  }
  return {
    // Once a minute; a site that does not answer only makes it wait.
    async tick(){if(busy||!on())return;busy=true;try{await round();}catch{/* the next minute tries again */}finally{busy=false;}}
  };
}
// For the page. Money in dollars; pct in percent of the account.
export function flowView(data,running,rule=FLOW){
  if(!data?.since)return null;
  const days=data.days??[],n=days.length,net=data.net??0,best=sum(days.map(x=>x[1]).sort((a,b)=>b-a).slice(0,5));
  const held=Object.entries(data.pos??{}).map(([c,p])=>({coin:c.replace(/USDT$/,''),usd:p.usd}));
  return {since:data.since*DAY,day:n?days[n-1][0]*DAY:null,running:!!running,days:n,net,account:rule.start+net,need:rule.need,reading:data.past!==true,
    up:held.filter(x=>x.usd>0).sort((a,b)=>b.usd-a.usd),down:held.filter(x=>x.usd<0).sort((a,b)=>a.usd-b.usd),
    sure:sure(days.map(x=>x[2]*100)),recent:days.slice(-7).reverse().map(([d,usd,r])=>({at:d*DAY,usd,pct:r*100})),
    verdict:n<rule.need?'too few':net>0&&net-best>0?'passing':'failing'};
}
