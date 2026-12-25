// The coin finder. It asks Jupiter's public coin list (free, works without a key) which of the new Pump coins get busy, and how much of the coin its
// creator still holds. Why: a hot coin has 50 to 200 trades in its first 20 seconds. The free live link always misses some of them, and a coin with one
// missing trade was "creator unknown", so it never came to the AI. Paper only: it looks, it never buys, sells or changes a rule.
import {address,PAPER} from './strategy.mjs';

const ASK='https://api.jup.ag/tokens/v2/search?query=';
// One question every 4 s (2 s for a coin that waits for its proof): without a key Jupiter allows about 5 in 10 s, and the price offers need some of them.
export const GAP_MS=4000,URGE_MS=2000,REST_MS=15000,MOST=100,OLD_MS=3600000,PLACES=16,EXTRA=6;
const BUSY={capMin:5000,capMax:PAPER.capMax,buys:8}; // a little before the buy rules, so the live trades flow when the coin gets there
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;

// feed: births() and setKept() in feed.mjs. on() = the paper bot runs. quiet() = the bot asks Jupiter for a price right now.
// chain(mint,creator) = how many tokens the creator holds, from the Solana chain (net.mjs): asked for one coin at a time, and only when Jupiter does not answer.
// also = {capMin,capMax}: the sizes of the second paper account (wide.mjs). Its coins (spare) stand on extra places of the live link, and only
// fill the room that a question has left.
// count = {day,seen,near,ok} in the saved state: how far the coins of today got.
export function createRadar({feed,api=(...a)=>fetch(...a),on=()=>true,quiet=()=>false,count={},chain=null,also=null,now=()=>Date.now()}){
  const seen=new Map(),urged=new Set();let last=-Infinity,rest=0,why='',busy=false,chainAt=-Infinity,reading=false; // seen: mint -> {at,cap,busy,near,ok}
  const tally=k=>{const d=new Date(now()).toISOString().slice(0,10);if(count.day!==d)Object.assign(count,{day:d,seen:0,near:0,ok:0});count[k]++;};
  // How overdue a coin is: a busy one and one in its first minute each time (a hot coin is in the buy range after 10 to 40 s), a new one every 10 s, one
  // that has grown every 20 s, the others every 45 s for ten minutes.
  const due=(c,age,t)=>{const wait=c?.busy?1:age<60000?GAP_MS:age<180000?10000:c?.cap>=3500?20000:age<600000?45000:0;const since=t-(c?.at??-1e7);return wait?(since<0?1e7:since)/wait:0;};
  async function ask(mints){
    last=now();let rows=null,status=0;
    try{const r=await api(ASK+mints.join(','),{redirect:'error',signal:AbortSignal.timeout(8000)});status=r.status;if(r.ok)rows=await r.json();}catch{/* no answer */}
    if(!Array.isArray(rows)){why=status===429?'busy':'silent';rest=now()+REST_MS;return null;}
    why='';return rows;
  }
  function read(rows,at){
    for(const x of rows){
      if(!address(x?.id)||!feed.births().has(x.id))continue;
      const cap=num(x.mcap)??0,s=x.stats5m??{},buys=num(s.numBuys)??0,sells=num(s.numSells)??0,share=num(x.audit?.devBalancePercentage),supply=num(x.circSupply);
      const asOf=Date.parse(x.updatedAt);
      const ok=x.audit?feed.setKept({mint:x.id,creator:x.dev,tokens:share===null||supply===null?null:share/100*supply,at,asOf:Number.isFinite(asOf)?asOf:at}):null;
      let c=seen.get(x.id);if(!c)seen.set(x.id,c={});if(!c.told){c.told=true;tally('seen');} // a coin may be listed only at the second question
      const live=cap>=BUSY.capMin&&cap<=BUSY.capMax&&buys>=BUSY.buys&&buys>=sells;
      if(!c.near&&live&&cap>=PAPER.capMin&&buys>=15){c.near=true;tally('near');}
      if(c.near&&ok===true&&!c.ok){c.ok=true;tally('ok');}
      Object.assign(c,{at,cap,buys,busy:live&&ok!==false,traders:num(s.numTraders),also:!!also&&!live&&ok!==false&&cap>=also.capMin&&cap<=also.capMax&&buys>=BUSY.buys&&buys>=sells});
    }
  }
  // True when the chain answered. No tokens in the first 20 s may only mean that the server has not seen the launch yet.
  async function onChain(mint){
    const b=feed.births().get(mint),t=now();if(!chain||!b?.creator)return false;
    let n=null;try{n=await chain(mint,b.creator);}catch{/* no answer */}
    if(num(n)===null)return false;
    feed.setKept({mint,creator:b.creator,tokens:n===0&&t-b.at<20000?null:n,at:t});return true;
  }
  const most=(k,n)=>[...seen].filter(([,c])=>c[k]&&now()-c.at<30000).sort((a,b)=>b[1].buys-a[1].buys).slice(0,n).map(x=>x[0]);
  const hot=()=>on()?most('busy',PLACES):[];
  return {
    hot,spare:()=>on()?most('also',EXTRA):[],
    traders(mint){const c=seen.get(mint);return c&&now()-c.at<60000?c.traders??null:null;}, // different wallets in 5 minutes, as Jupiter counts them
    // A coin that fits every rule and only waits for its proof: the next question is about it, and comes sooner.
    urge(mint){urged.delete(mint);urged.add(mint);if(urged.size>20)urged.delete(urged.values().next().value);},
    // One question about up to 100 coins, when it is time for one. true = asked and answered.
    async round(){
      const t=now();if(t<last||t<chainAt){last=chainAt=-Infinity;rest=0;} // the server's clock was set back
      if(on()&&chain&&t<rest&&urged.size&&!reading&&t-chainAt>=URGE_MS){
        const mint=[...urged].at(-1);urged.delete(mint);chainAt=t;reading=true;try{return await onChain(mint);}finally{reading=false;}
      }
      if(busy||!on()||quiet()||t<rest||t-last<(urged.size?URGE_MS:GAP_MS))return false;
      const list=[],births=feed.births();for(const m of seen.keys())if(!births.has(m))seen.delete(m);
      for(const [mint,b] of births){const age=t-b.at;if(age>OLD_MS){seen.delete(mint);continue;}const d=due(seen.get(mint),age,t);if(d>=1||urged.has(mint))list.push([mint,urged.has(mint)?Infinity:seen.get(mint)?.busy?1e9:d]);}
      if(!list.length)return false;
      const mints=list.sort((a,b)=>b[1]-a[1]).slice(0,MOST).map(x=>x[0]);
      for(const [m,c] of seen)if(c.also&&t-c.at>=GAP_MS&&mints.length<MOST&&!mints.includes(m))mints.push(m);
      urged.clear();busy=true;
      try{
        const rows=await ask(mints);if(!rows)return false;
        read(rows,t);for(const m of mints){const c=seen.get(m);if(!c)seen.set(m,{at:t});else c.at=t;} // not listed yet: it waits its turn like the others
        feed.setHot(hot());return true;
      }finally{busy=false;}
    },
    // The last look before a buy. true = the creator holds all they ever had, false = not any more, null = nobody can say (then the chain is asked).
    // Only an answer of the last 3 s counts. Jupiter has more than one server: an answer older than one we had is asked again, once.
    async look(mint){
      const was=feed.births().get(mint);if(!was)return null;
      const since=t=>was.kept&&was.kept.at>=t&&was.kept.at<=now();
      if(since(now()-2999))return was.kept.ok;
      for(let i=0;i<2;i++){
        const t=now(),rows=await ask([mint]);if(!rows)return await onChain(mint)&&since(t)?was.kept.ok:null;
        read(rows,t);if(since(t))return was.kept.ok;
        if(!rows.some(x=>x?.id===mint))return null;
      }
      return null;
    },
    text:()=>!on()||!why?'':why==='busy'?'Jupiter gets too many questions from this server right now, so fewer coins can be checked. Your own free JUPITER_API_KEY in Render solves it':'Jupiter does not answer right now, so fewer coins can be checked. It asks again by itself'
  };
}

// How far the coins of today got, for the status card. log = the AI's answers: coins are counted, not questions.
export function radarLine(count,log,day){
  const c=count?.day===day?count:{},asked=new Set(log.filter(x=>x.role&&!x.pick&&new Date(x.at??x.time).toISOString().slice(0,10)===day).map(x=>x.mint??x.at??x.time)).size;
  return `Coin finder today: ${c.seen??0} new coins looked at → ${c.near??0} came into the $${PAPER.capMin/1000}k to $${PAPER.capMax/1000}k size with 15 buys → ${c.ok??0} whose creator still holds → the AI was asked about ${asked}`;
}
