// Practice data for learning. A coin that comes near the buy rules is followed for 15 minutes, bought or not, and saved as one line:
// what it looked like, who had bought it, where its price went, and when the early buyers and the creator sold. Any exit can be tried
// on such a line later. It only looks: nothing here buys, sells or changes a rule.
import {eligible,PAPER,day} from './strategy.mjs';

export const FOLLOW_MS=15*60000;
const AGAIN_MS=3600000,QUIET_S=120,MAX_OPEN=60,MAX_PATH=600,MAX_OUT=60,MAX_SEEN=5000,BUYERS=20;
const NEAR={capMin:6000,capMax:20000,buys:10,volume:300}; // wider than the buy rules, so stricter and looser rules can both be tried
const near=q=>q.price>0&&q.cap>=NEAR.capMin&&q.cap<=NEAR.capMax&&q.buys>=NEAR.buys&&q.buys>=q.sells&&q.volume>=NEAR.volume&&q.change>0;
const r=(n,k)=>Number.isFinite(n)?Number(n.toFixed(k)):null;

// save(line): writes it. count = {n,whole,day,today,since} in the saved state: coins saved, and those of them followed to the end. watched() = the coins the live feed follows now. on() = paper mode.
// A line has: k 'near' or 'rule' (the moment it first came near the rules, or first fitted all of them), t, mint, p (USD),
// at (the numbers then), buyers [[wallet, SOL bought, SOL sold]], path [[second, % from p]], hi and lo [second, %], out [[second, buyer, SOL]],
// dev (second the creator's first sale was seen, or null), last (second of the last trade), n (trades), and cut: from that second on the
// coin was not watched, so the line says nothing about what came after. end: 'time' (15 minutes), 'quiet' (no trade for two minutes, then no
// longer watched) or 'stopped' (the server stopped).
export function createGather({feed,save,count,watched,on,now=()=>Date.now()}){
  const open=new Map(),seen=new Map();
  const sec=f=>Math.round((now()-f.t)/1000);
  function finish(key,end){
    const f=open.get(key);open.delete(key);
    const {step,...line}=f;
    try{save({...line,end});}catch{return;}
    if(f.k!=='near')return; // the second line of the same coin
    if(count.day!==day()){count.day=day();count.today=0;}
    count.n=(count.n??0)+1;count.today++;count.since??=f.t;if(f.cut===null||end==='quiet')count.whole=(count.whole??0)+1;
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
      buyers:wallets.sort((a,b)=>b[1]-a[1]).slice(0,BUYERS).map(w=>[w[0],r(w[1],3),r(w[2],3)]),path:[[0,0]],hi:[0,0],lo:[0,0],out:[],dev:null,last:0,n:0,cut:null,step:1});
  }
  function follow(f,x,q){
    const s=sec(f),up=r((q.price/f.p-1)*100,1);
    f.n++;f.last=s;
    if(x.side==='sell'&&x.time>=f.t){
      const i=f.buyers.findIndex(b=>b[0]===x.wallet);if(i>=0&&f.out.length<MAX_OUT)f.out.push([s,i,r(x.sol,3)]);
      if(f.dev===null&&f.at.dev!==true&&feed.safetyOf(f.mint,now())?.creatorSold===true)f.dev=s;
    }
    if(up>f.hi[1])f.hi=[s,up];if(up<f.lo[1])f.lo=[s,up];
    // A point at each move of 1%. A wild coin gets wider steps, so its line stays small.
    if(Math.abs(up-f.path.at(-1)[1])<f.step)return;
    if(f.path.length>=MAX_PATH){f.path=f.path.filter((_,i)=>i%2===0);f.step*=2;}
    f.path.push([s,up]);
  }
  return {
    size:()=>open.size,open:()=>[...open.values()],
    // Every trade the feed took in. An error here must never reach the feed or a sale.
    trade(x){
      try{
        const mine=['near','rule'].map(k=>open.get(x.mint+k));
        if(!on())return;
        const q=feed.quote(x.mint,now());if(!q)return;
        for(const f of mine)if(f&&f.cut===null&&sec(f)*1000<FOLLOW_MS)follow(f,x,q);
        if(!near(q))return;
        if(!mine[0])start('near',q);
        if(!mine[1]&&eligible(q,PAPER))start('rule',q);
      }catch{/* one trade not looked at */}
    },
    // Every few seconds: end the lines that are 15 minutes old, and mark those whose coin is not watched any more.
    sweep(){
      if(!open.size)return;
      let list=null;try{if(on()&&feed.status(now()).up)list=watched();}catch{/* not known: as if not watched */}
      for(const [key,f] of [...open]){
        if(f.cut===null&&!list?.has(f.mint)&&sec(f)*1000<FOLLOW_MS){
          f.cut=sec(f);
          if(list&&f.cut-f.last>=QUIET_S){finish(key,'quiet');continue;} // the feed gives a place in the list away after two minutes without a trade
        }
        if(sec(f)*1000>=FOLLOW_MS)finish(key,'time');
      }
    },
    // The server stops: what was seen so far is kept.
    stop(){for(const [key,f] of [...open]){f.cut??=sec(f);finish(key,'stopped');}}
  };
}
// The line under "What we learned".
export function gatherLine(c){
  if(!c)return 'Practice data is off.';
  if(!c.n)return 'Practice data: none yet. Each coin that comes near the buy rules is followed for 15 minutes, bought or not.';
  return 'Practice data: '+c.n+(c.n===1?' coin':' coins')+' saved, '+(c.day===day()?c.today:0)+' today, '+(c.whole??0)+' followed to the end. The bot saves the price, who bought and who sold, also for coins it does not buy. This is what it can learn from.';
}
