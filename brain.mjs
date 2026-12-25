// The AI account: a third paper account where the AI decides (the owner's wish, 2026-12-25). Grok is asked BEFORE a buy, about one coin at a time
// that fits the new rules (wide.mjs) and the safety check. Only a LIKE lets this account buy it, and DeepSeek's SELL sells at once. The code
// still guards it: the same safety check and price offers, a stop at -15%, creator sold, 10 minutes at most, and no new buys after $10 lost in a
// day. Its own practice money. Paper only: its trades never count for the lock on real money (its AI cost does, on the safe side), and it
// changes nothing in the other accounts.
import {eligible,exitOnTrade,freshPrice,lossBlocks,rollover} from './strategy.mjs';
import {shadowBook} from './engine.mjs';
import {safety} from './safety.mjs';
import {heldMints,heldOf,seat} from './held.mjs';
import {aiLimitOf,aiToday} from './roles.mjs';
import {WIDE,TRADERS,GOAL,stats,better} from './wide.mjs';

export const BRAIN=Object.freeze({...WIDE,takeProfitPct:50}); // +50%: only for when DeepSeek does not answer
const LIKE_MS=60000,AGAIN_MS=1800000,GAP_MS=30000,SELL_MS=15000,ALL_REST=15000,REST=45000,FAIL_REST=600000,KEEP=300,PART=.6; // PART = the most of the day's AI money for picks

// people(mint) = different traders in 5 minutes. The rest as in createWide.
export function createBrain({state,feed,people=null,quotes=null,calm=()=>true,save=()=>{},on=()=>true,now=()=>Date.now()}){
  const st=state.brain??={since:now(),book:shadowBook(state.paper)},book=st.book;st.picks??=[];st.usd??=0;
  const resting=new Map(),selling=new Map();let until=0,asking=null,restUntil=0;
  const many=people??(mint=>new Set((feed()?.trades(mint)??[]).filter(x=>now()-x.time<=300000).map(x=>x.wallet)).size);
  const last=mint=>st.picks.findLast(p=>p.mint===mint),price=mint=>feed()?.quote(mint)?.price;
  // Grok's LIKE of the last minute, and the price is still about the one it was asked at.
  const liked=mint=>{const p=last(mint);if(!(p?.like===true&&!p.bought&&now()-p.said<=LIKE_MS))return false;const k=price(mint)/p.price;return k>=.85&&k<=1.3;};
  // The money for picks grows with the day, so it is not all gone in the first hours.
  const money=()=>{const ai=state.ai;aiToday(ai);if(st.day!==ai.day){st.day=ai.day;st.today=0;}
    if(ai.owed){st.usd+=ai.owed;st.today+=ai.owed;delete ai.owed;} // a call without an answer (bookPending)
    return st.today<aiLimitOf(ai)*PART*Math.min(1,.1+(now()%864e5)/864e5);};
  return {book,rules:BRAIN,quotes,save,job:null,
    no:mint=>resting.get(mint)>now()?'its price offer was not good a moment ago':liked(mint)?null:'the AI did not say LIKE',
    turn:()=>until<=now()&&calm(),
    after(result,mint){for(const [m,t] of resting)if(t<=now())resting.delete(m);until=now()+ALL_REST;if(/^Buy/.test(result)){const p=last(mint);if(p)p.bought=true;}else resting.set(mint,now()+REST);},
    // The next coin to ask Grok about, or null.
    next(){
      const f=feed(),t=now();rollover(book);
      if(!on()||asking||t<restUntil||!f?.status().up||heldOf(book).length>=BRAIN.hold||book.daily<=-BRAIN.dayLossUsd||!(book.cash>=10)||t-(st.picks.at(-1)?.at??0)<GAP_MS||st.picks.some(p=>liked(p.mint))||!money())return null;
      const held=heldMints(book),lost=lossBlocks(book);
      return f.quotes().filter(q=>eligible(q,BRAIN)&&q.mint!==book.last&&freshPrice(q)&&!held.includes(q.mint)&&!lost?.has(q.mint)&&!(t-(last(q.mint)?.at??0)<AGAIN_MS)&&safety(f.safetyOf(q.mint)).ok&&many(q.mint)>=TRADERS)
        .sort((a,b)=>(b.buys-b.sells)-(a.buys-a.sells))[0]?.mint??null;
    },
    // The question is on its way / the answer, or null when the call failed.
    asked(mint,p){asking={mint,at:now(),price:p};st.picks.push(asking);if(st.picks.length>KEEP)st.picks.splice(0,st.picks.length-KEEP);},
    answer(grok,cost){if(!asking)return;Object.assign(asking,{said:now(),like:grok?.like??null,score:grok?.score??null,why:grok?.why??'No answer'},grok?{grok}:{});asking=null;if(!grok)restUntil=now()+FAIL_REST;money();st.usd+=cost;st.today+=cost;},
    // Grok's opinion of the last 2 minutes, for a trade of any account in the same coin.
    known(mint){const p=last(mint);return p?.grok&&now()-p.said<=120000?p.grok:null;},
    spent(cost){st.usd+=cost;}, // DeepSeek's looks at its trades
    sell(mint,why){if(heldMints(book).includes(mint))selling.set(mint,{at:now(),why});},
    // Every second: carry out DeepSeek's SELL at a live price.
    async act(){
      if(state.ai?.owed)money();
      if(!on()||!feed()?.status().up)return;
      for(const [mint,s] of selling){
        if(now()-s.at>SELL_MS||!heldMints(book).includes(mint)){selling.delete(mint);continue;}
        const q=feed().quote(mint);if(!q||now()-(q.priceAt??q.at)>12000)continue;
        if(await exitOnTrade(seat(book,mint),q,on,BRAIN,()=>'the AI said sell')){selling.delete(mint);save();}
      }
    }
  };
}
// The third row of the rule test card.
export function brainView(state){
  const s=state.brain;if(!s)return null;rollover(s.book);
  const a=stats(s.book,s.since,BRAIN),y=stats(state.paper,s.since,{}),early=a.pct.length<GOAL||y.pct.length<GOAL;
  return {since:s.since,row:a.row,usd:Math.round(s.usd*1000)/1000,
    say:(early?`The AI account: ${a.pct.length} of ${GOAL} finished trades.`:'The AI account: '+better(y.pct,a.pct,'It')+(a.row.net-s.usd>0?' It made a profit after its AI cost.':' It made no profit after its AI cost.'))+' Grok decides what to buy and DeepSeek when to sell.',
    picks:s.picks.slice(-4).reverse().map(p=>({mint:p.mint,at:p.at,like:p.like??null,score:p.score??null,why:p.said?p.why:Date.now()-p.at<120000?'Asking now':'No answer',bought:!!p.bought}))};
}
