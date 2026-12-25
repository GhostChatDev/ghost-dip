// The AI account: a third paper account where the AI decides (the owner's wish, 2026-12-25). Grok is asked BEFORE a buy, about one coin at a time
// that fits the new rules (wide.mjs) and the safety check. Only a LIKE lets this account buy it, and DeepSeek's SELL sells at once. The code
// still guards it with the limits of the rule test: the same checks and price offers, +15%, -8%, 2 hours at most, and no new buys after $10 lost in a
// day. Its own practice money. Paper only: its trades never count for the lock on real money (its AI cost does, on the safe side), and it
// changes nothing in the other accounts.
import {eligible,exitOnTrade,freshPrice,lossBlocks,rollover} from './strategy.mjs';
import {safety} from './safety.mjs';
import {heldMints,heldOf,seat} from './held.mjs';
import {aiLimitOf,aiToday} from './roles.mjs';
import {WIDE,TRADERS,GOAL,stats,better,account} from './wide.mjs';

export const BRAIN=WIDE; // the same coins and limits as the rule test, so the difference is what the AI decides
const LIKE_MS=60000,AGAIN_MS=1800000,GAP_MS=30000,SELL_MS=15000,ALL_REST=15000,REST=45000,NEWS_MS=60000,LINE=5,FAIL_REST=600000,KEEP=300,PART=.6; // PART = the most of the day's AI money for picks

// All as in createWide.
export function createBrain({state,market,quotes=null,calm=()=>true,save=()=>{},on=()=>true,now=()=>Date.now()}){
  const was=state.brain,st=account(state,'brain',now()),book=st.book;st.picks??=[];st.usd??=0;
  if(was&&was!==st){st.day=was.day;st.today=was.today??0;} // the money of today is spent all the same
  const resting=new Map(),selling=new Map(),waits=new Map();let until=0,asking=null,restUntil=0;
  const last=mint=>st.picks.findLast(p=>p.mint===mint),price=mint=>market?.quote(mint)?.price;
  // Grok's LIKE of the last minute, and the price is still about the one it was asked at.
  const liked=mint=>{const p=last(mint);if(!(p?.like===true&&!p.bought&&now()-p.said<=LIKE_MS))return false;const k=price(mint)/p.price;return k>=.95&&k<=1.1;};
  // The money for picks grows with the day, so it is not all gone in the first hours.
  const money=()=>{const ai=state.ai;aiToday(ai);if(st.day!==ai.day){st.day=ai.day;st.today=0;}
    if(ai.owed){st.usd+=ai.owed;st.today+=ai.owed;delete ai.owed;} // a call without an answer (bookPending)
    return st.today<aiLimitOf(ai)*PART*Math.min(1,.1+(now()%864e5)/864e5);};
  // Could this account buy a coin now, and does the coin fit?
  const free=b=>heldOf(b).length<BRAIN.hold&&!(b.daily<=-BRAIN.dayLossUsd)&&b.cash>=10;
  const fits=q=>!!q&&eligible(q,BRAIN)&&safety(market.safetyOf(q.mint)).ok&&market.traders(q.mint)>=TRADERS;
  const open=(b,q)=>free(b)&&q.mint!==b.last&&!heldMints(b).includes(q.mint)&&!lossBlocks(b)?.has(q.mint);
  return {market,book,rules:BRAIN,quotes,save,job:null,asks:true,can:false,
    // Whose price market.mjs keeps new: 2 = X found nothing bad a moment ago, 1 = it is being asked, 0 = the rest.
    waits(mint){
      const t=now(),p=last(mint);if(p?.said)return t-p.said<=NEWS_MS&&p.grok?.x?.found!=='WARNING'?2:0;
      return asking?.mint===mint?1:0;
    },
    // The X check for the owner's own account: why it should not buy the coin now, or null. One answer serves both accounts. It waits a minute
    // at most, not behind five others, and not at all when nobody can be asked: then the rules decide alone.
    news(mint){
      const t=now(),p=last(mint);
      if(p?.said&&t-p.said<=AGAIN_MS)return p.grok?.x?.found==='WARNING'?'posts on X warn about it':null;
      if(p&&p!==asking&&t-p.at<AGAIN_MS)return null; // asked, but the answer never came: it is not asked again for a while
      if(!on()||!this.can||t<restUntil||!money()||!fits(market?.quote(mint)))return null;
      for(const [m,w] of waits)if(t-w.from>AGAIN_MS)waits.delete(m); // one minute a coin in all, also when it comes and goes
      const w=waits.get(mint)??{from:t};if(!waits.has(mint)&&[...waits].filter(([m,x])=>t-x.from<=NEWS_MS&&!last(m)?.said).length>=LINE)return null;waits.set(mint,w);return t-w.from<=NEWS_MS?'waiting for the X check':null;
    },
    no:mint=>resting.get(mint)>now()?'its price offer was not good a moment ago':liked(mint)?null:'the AI did not say LIKE',
    turn:()=>until<=now()&&calm(),
    after(result,mint){for(const [m,t] of resting)if(t<=now())resting.delete(m);until=now()+ALL_REST;if(/^Buy/.test(result)){const p=last(mint);if(p)p.bought=true;}else resting.set(mint,now()+REST);},
    // The next coin to ask Grok about, or null.
    next(){
      const f=market,t=now(),both=[book,state.paper];both.forEach(rollover);
      if(!on()||asking||t<restUntil||!f?.status().up||!both.some(free)||t-(st.picks.at(-1)?.at??0)<GAP_MS||!money())return null;
      return f.quotes().filter(q=>fits(q)&&freshPrice(q)&&!(t-(last(q.mint)?.at??0)<AGAIN_MS)&&both.some(b=>open(b,q)))
        .sort((a,b)=>waits.has(b.mint)-waits.has(a.mint)||(b.buys-b.sells)-(a.buys-a.sells))[0]?.mint??null;
    },
    // The question is on its way / the answer, or null when the call failed.
    asked(mint,p){asking={mint,at:now(),price:p};st.picks.push(asking);if(st.picks.length>KEEP)st.picks.splice(0,st.picks.length-KEEP);},
    answer(grok,cost){if(!asking)return;Object.assign(asking,{said:now(),like:grok?.like??null,score:grok?.score??null,why:grok?.why??'No answer'},grok?{grok}:{});asking=null;if(!grok)restUntil=now()+FAIL_REST;money();st.usd+=cost;st.today+=cost;},
    // Grok's opinion of the last half hour, for a trade of any account in the same coin: one X search a coin.
    known(mint){const p=last(mint);return p?.grok&&now()-p.said<=AGAIN_MS?p.grok:null;},
    spent(cost){st.usd+=cost;}, // DeepSeek's looks at its trades
    sell(mint,why){if(heldMints(book).includes(mint))selling.set(mint,{at:now(),why});},
    // Every second: carry out DeepSeek's SELL at a live price.
    async act(){
      if(state.ai?.owed)money();
      if(!on()||!market?.status().up)return;
      for(const [mint,s] of selling){
        if(now()-s.at>SELL_MS||!heldMints(book).includes(mint)){selling.delete(mint);continue;}
        const q=market.quote(mint);if(!q||now()-(q.priceAt??q.at)>12000)continue;
        if(await exitOnTrade(seat(book,mint),q,on,BRAIN,()=>'the AI said sell')){selling.delete(mint);save();}
      }
    }
  };
}
// The third row of the rule test card.
export function brainView(state){
  const s=state.brain;if(!s)return null;rollover(s.book);
  const a=stats(s.book,s.since,BRAIN),y=stats(state.paper,Math.max(s.since,state.big?.since??0),{}),early=a.pct.length<GOAL||y.pct.length<GOAL;
  return {since:s.since,row:a.row,usd:Math.round(s.usd*1000)/1000,
    say:(early?`The AI account: ${a.pct.length} of ${GOAL} finished trades.`:'The AI account: '+better(y.pct,a.pct,'It')+(a.row.net-s.usd>0?' It made a profit after its AI cost.':' It made no profit after its AI cost.'))+' Grok decides what to buy and DeepSeek when to sell.',
    picks:s.picks.slice(-4).reverse().map(p=>({mint:p.mint,at:p.at,like:p.like??null,score:p.score??null,why:p.said?p.why:Date.now()-p.at<120000?'Asking now':'No answer',x:p.grok?.x?.found??null,xWhy:p.grok?.x?.why??'',bought:!!p.bought}))};
}
