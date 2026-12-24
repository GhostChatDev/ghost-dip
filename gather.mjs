// Practice data for learning. A coin that comes near the buy rules is followed for 15 minutes, bought or not, and saved as one line:
// what it looked like, who had bought it, where its price went, and when the early buyers and the creator sold. Any exit can be tried
// on such a line later. It only looks: nothing here buys, sells or changes a rule.
import {eligible,PAPER,day} from './strategy.mjs';

export const FOLLOW_MS=15*60000;
const AGAIN_MS=3600000,QUIET_S=110,LOST_S=120,BLIND_MS=30000,MAX_OPEN=60,MAX_TURNS=240,MAX_OUT=60,MAX_GAPS=20,MAX_SEEN=5000,BUYERS=20;
const NEAR={capMin:6000,capMax:20000,buys:10,volume:300}; // wider than the buy rules, so stricter and looser rules can both be tried
const near=q=>q.price>0&&q.cap>=NEAR.capMin&&q.cap<=NEAR.capMax&&q.buys>=NEAR.buys&&q.buys>=q.sells&&q.volume>=NEAR.volume&&q.change>0;
const r=(n,k)=>Number.isFinite(n)?Number(n.toFixed(k)):null;
const cut1=n=>Math.trunc(n*10)/10; // towards zero: 19.96% must not read as 20%
const level=up=>up>100?100+Math.floor(Math.log((100+up)/200)/Math.log(1.03)):Math.trunc(up); // whole percents, and steps of 3% once the price has doubled
const move=(a,b)=>Math.abs((100+b)/(100+a)-1)*100; // from a% to b%, as a price move in %

// save(line): writes it; false = it could not. count = {n,whole,day,today,since} in the saved state: coins followed, and those of them followed to
// the end without a gap. watched() = the coins the live link watches now. on() = paper mode.
// A line has: k 'near' or 'rule' (the moment it first came near the rules, or first fitted all of them), t, mint, p (USD),
// at (the numbers then), buyers [[wallet, SOL bought, SOL sold]], path [[second, % from p]], hi and lo [second, %], out [[second, buyer, SOL]],
// dev (second of the creator's first sale, or null), last (second of the last trade), n (trades), gaps [[from, to]]: seconds in which the coin was not
// watched, so trades may be missing there, and to = the second up to which it was followed. end: 'time' (15 minutes), 'quiet' (no trade for two
// minutes), 'lost' (not watched for two minutes) or 'stopped' (the server stopped).
export function createGather({feed,save,count,watched,on,now=()=>Date.now()}){
  const open=new Map(),seen=new Map();
  const at=(f,t)=>Math.max(0,Math.round((t-f.t)/1000)),sec=f=>at(f,now());
  // The path keeps the first trade that reaches each new whole percent up or down, and the first that falls each whole percent below the
  // top so far. So a fixed exit and a trailing stop are found at their own second. The turns between them get wider steps on a wild coin, so its line stays small.
  function finish(key,end){
    const f=open.get(key);open.delete(key);
    const {step,turns,marks,top,floor,fall,peak,from,seenAt,traded,...line}=f;
    line.to=from??sec(f);line.path=[[0,0,0],...marks,...turns].sort((a,b)=>a[2]-b[2]).map(([s,up])=>[s,up]);
    try{if(save({...line,end})===false)return;}catch{return;}
    if(f.k!=='near'||end==='stopped')return; // the second line of the same coin; or half a line: after the restart the coin gets a new one
    if(count.day!==day()){count.day=day();count.today=0;}
    count.n=(count.n??0)+1;count.today++;count.since??=f.t;if(!f.gaps.length&&end!=='lost')count.whole=(count.whole??0)+1;
  }
  function start(k,q){
    const key=q.mint+k;
    if(open.size>=MAX_OPEN||now()-(seen.get(key)??-Infinity)<AGAIN_MS)return;
    seen.delete(key);seen.set(key,now());if(seen.size>MAX_SEEN)seen.delete(seen.keys().next().value);
    const s=feed.safetyOf(q.mint,now()),all=feed.trades(q.mint),by=new Map();
    for(const x of all){const w=by.get(x.wallet)??[x.wallet,0,0];w[x.side==='buy'?1:2]+=x.sol;by.set(x.wallet,w);}
    const wallets=[...by.values()].filter(w=>w[1]>0),old=all.filter(x=>now()-x.time>=15000).at(-1);
    open.set(key,{v:1,k,t:now(),mint:q.mint,p:q.price,at:{cap:Math.round(q.cap),buys:q.buys,sells:q.sells,change:r(q.change,1),volume:Math.round(q.volume),
      wallets:wallets.length,buyers30:s?.buyers30??null,topShare:r(s?.topShare,3),dev:s?.creatorSold??null,first:Math.round((now()-all[0].time)/1000),up15:old?r((q.native/old.price-1)*100,1):null},
      buyers:wallets.sort((a,b)=>b[1]-a[1]).slice(0,BUYERS).map(w=>[w[0],r(w[1],3),r(w[2],3)]),hi:[0,0],lo:[0,0],out:[],dev:null,last:0,n:0,gaps:[],
      marks:[],turns:[],top:0,floor:0,fall:0,peak:null,step:1,from:null,seenAt:now(),traded:all.at(-1).time}); // from here on: only while it is open
  }
  function follow(f,x,q){
    const s=sec(f),then=at(f,x.time),real=(q.price/f.p-1)*100,up=cut1(real); // then = the second of its block: a trade reaches the bot a little later, a repaired one much later
    f.n++;f.last=Math.max(f.last,then);f.traded=Math.max(f.traded,x.time);
    if(x.side==='sell'){const i=f.buyers.findIndex(b=>b[0]===x.wallet);if(i>=0&&f.out.length<MAX_OUT)f.out.push([then,i,r(x.sol,3)]);}
    if(f.dev===null&&f.at.dev!==true&&feed.safetyOf(f.mint,now())?.creatorSold===true)f.dev=then;
    let first=real>0?level(real)>level(f.top):level(real)<level(f.floor);
    if(real>f.top){f.top=real;f.peak=[s,up,f.n];}
    f.floor=Math.min(f.floor,real);
    if(up>f.hi[1])f.hi=[s,up];if(up<f.lo[1])f.lo=[s,up];
    const fall=(1-(100+real)/(100+f.top))*100;
    if(Math.trunc(fall)>Math.trunc(f.fall)){first=true;if(f.peak){f.marks.push(f.peak);f.peak=null;}} // the top itself belongs to it
    f.fall=Math.max(f.fall,fall);
    if(first){f.marks.push([s,up,f.n]);if(f.peak?.[2]===f.n)f.peak=null;return;}
    const last=((f.turns.at(-1)?.[2]??0)>(f.marks.at(-1)?.[2]??0)?f.turns:f.marks).at(-1)?.[1]??0;
    if(move(last,up)<f.step)return;
    f.turns.push([s,up,f.n]);
    while(f.turns.length>MAX_TURNS){f.step*=1.5;let was=null;f.turns=f.turns.filter(p=>(was===null||move(was,p[1])>=f.step)&&(was=p[1],true));}
  }
  // Is the coin watched right now? If not, a gap begins at the last moment that was surely good.
  function look(key,f,list,blindFrom){
    const good=!!list?.has(f.mint);
    if(good){
      if(f.from!==null){if(f.gaps.length<MAX_GAPS)f.gaps.push([f.from,sec(f)]);else f.gaps.at(-1)[1]=sec(f);f.from=null;}
      f.seenAt=now();return;
    }
    if(f.from===null){
      if(list&&now()-f.traded>=QUIET_S*1000){finish(key,'quiet');return;} // the live link gives its place away after two minutes without a trade
      f.from=at(f,Math.min(f.seenAt,blindFrom));
    }
    if(sec(f)-f.from>=LOST_S)finish(key,'lost');
  }
  return {
    size:()=>open.size,open:()=>[...open.values()],
    // Followed coins that still trade: the live link gives them a place on top of the bot's own (net.mjs), so a coin that rose out of the buy range stays.
    wanted:()=>[...new Set([...open.values()].filter(f=>now()-f.traded<QUIET_S*1000).map(f=>f.mint))],
    // Every trade the feed took in. An error here must never reach the feed or a sale.
    trade(x){
      try{
        if(!on())return;
        const mine=['near','rule'].map(k=>open.get(x.mint+k)),q=feed.quote(x.mint,now());if(!q)return;
        for(const f of mine)if(f&&now()-f.t<FOLLOW_MS)follow(f,x,q);
        if(!near(q))return;
        if(!mine[0])start('near',q);
        if(!mine[1]&&eligible(q,PAPER))start('rule',q);
      }catch{/* one trade not looked at */}
    },
    // The live link to the chain just broke: trades are missing from now on, also when it is back before the next look.
    lost(){for(const f of open.values())f.from??=sec(f);},
    // Every few seconds: end the lines that are 15 minutes old, and mark those whose coin is not watched any more.
    sweep(){
      if(!open.size)return;
      let list=null,blindFrom=Infinity;
      try{
        const s=feed.status(now()),blind=!(s.tradeAge<BLIND_MS); // no trade of any coin: the link is dead, also when it did not say so
        if(blind)blindFrom=now()-(s.tradeAge??0);
        if(on()&&s.rpc.up&&!blind)list=watched();
      }catch{/* not known: as if not watched */}
      for(const [key,f] of [...open]){if(now()-f.t>=FOLLOW_MS)finish(key,'time');else look(key,f,list,blindFrom);}
    },
    // The server stops: what was seen so far is kept.
    stop(){for(const key of [...open.keys()])finish(key,'stopped');}
  };
}
// The line under "What we learned".
export function gatherLine(c){
  if(!c)return 'Practice data is off.';
  if(!c.n)return 'Practice data: none yet. Each coin that comes near the buy rules is followed for 15 minutes, or until it goes quiet, bought or not.';
  return 'Practice data: '+c.n+(c.n===1?' coin':' coins')+' saved, '+(c.day===day()?c.today:0)+' today, '+(c.whole??0)+' followed to the end. The bot saves the price, who bought and who sold, also for coins it does not buy. This is what it can learn from.';
}
