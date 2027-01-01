// Ghost Dip: one agent, one practice account (the owner's wish, 2026-12-25). The rules find a coin that jumps (bigrules.mjs, market.mjs), and one
// quick model, the Trader, decides if it is bought and when it is sold early (voters.mjs). Code keeps the limits: the size of a trade, +8%, -8%, 5 minutes, 3 coins, $10 a day. Paper only: real money does not ask it anything.
// The questions themselves are in team.mjs. When the models cannot be asked, the rules trade alone, so it never stands still for them.
import {eligible,exitOnTrade,freshPrice,lossBlocks,stopPause} from './strategy.mjs';
import {safety} from './safety.mjs';
import {heldMints,heldOf,seat} from './held.mjs';
import {WIDE,TRADERS} from './bigrules.mjs';
import {VOTERS,tally} from './voters.mjs';
import {closedTrades} from './learn.mjs';

const HOLDS=60000,AGAIN=300000,WAIT=15000,SELL_MS=15000,KEEP=600,JUDGE=20;

// state.agent = {picks: every vote}. buys() = may new coins be bought at all (the owner's switch, SMALL_BUYS)?
export function createBrain({state,market,save=()=>{},off=()=>false,on=()=>true,buys=()=>true,now=()=>Date.now()}){
  const st=state.agent??={since:now(),picks:[]},book=()=>state.paper,selling=new Map(),line=new Map();
  const last=mint=>st.picks.findLast(p=>p.mint===mint),price=mint=>market?.quote(mint)?.price,age=t=>now()-t;
  delete st.warned;delete st.noes; // of the models before these
  const free=b=>heldOf(b).length<WIDE.hold&&!(b.daily<=-WIDE.dayLossUsd)&&b.cash>=(WIDE.minBuy??10)&&!stopPause(b,WIDE); // no question about a coin it could not buy
  // Could it buy this coin now?
  const fits=q=>!!q&&eligible(q,WIDE)&&safety(market.safetyOf(q.mint)).ok&&market.traders(q.mint)>=TRADERS;
  const open=q=>{const b=book();return free(b)&&q.mint!==b.last&&!heldMints(b).includes(q.mint)&&!lossBlocks(b)?.has(q.mint);};
  const due=p=>!p||(p.said?p.buy===false?age(p.said)>AGAIN:age(p.said)>HOLDS:age(p.at)>HOLDS); // may it be asked (again)?
  return {can:false, // team.mjs says every second if the models can be asked
    // Why Ghost Dip does not buy the coin now, or null.
    news(mint){
      if(off())return null; // the AI is switched off: an old vote counts for nothing
      const p=last(mint);
      if(p&&!due(p)){
        if(!p.said)return age(p.at)<=WAIT?'waiting for the Trader':null;
        if(p.buy===false)return 'the '+nameOf(tally(p.votes??[]).by)+' said no';
        if(p.buy===null)return null; // no answers: the rules decide
        const k=price(mint)/p.price;return k>=.95&&(WIDE.chase||k<=1.1)?null:'the price moved since the vote';
      }
      if(!on()||!this.can||!fits(market?.quote(mint)))return null;
      for(const [m,t] of line)if(age(t)>AGAIN)line.delete(m);
      if(!line.has(mint))line.set(mint,now());
      return age(line.get(mint))<=WAIT?'waiting for the Trader':null;
    },
    // Whose price market.mjs keeps new: 2 = the models said yes a moment ago, 1 = they are being asked.
    waits(mint){const p=last(mint);return !p||due(p)?0:p.said?p.buy===true?2:0:1;},
    // The next coin to vote on, or null.
    next(){
      if(!on()||!buys()||!market?.status().up||!free(book()))return null;
      return market.quotes().filter(q=>due(last(q.mint))&&fits(q)&&freshPrice(q)&&open(q)).sort((a,b)=>line.has(b.mint)-line.has(a.mint)||(b.buys-b.sells)-(a.buys-a.sells))[0]?.mint??null;
    },
    asked(mint,p){line.delete(mint);st.picks.push({mint,at:now(),price:p});if(st.picks.length>KEEP)st.picks.splice(0,st.picks.length-KEEP);},
    // votes = [{who,yes: true, false or null (no answer),why}]
    voted(mint,votes){
      const p=last(mint);if(p&&!p.said)Object.assign(p,{said:now(),votes,buy:tally(votes).buy});
    },
    // A word that came after the decision: written beside it, it changes nothing.
    noted(mint,vote){const p=last(mint);if(p?.said&&!p.votes.some(v=>v.who===vote.who))p.votes.push(vote);},
    // time = when the trade was bought: a word on one trade never sells the next one in the same coin.
    sell(mint,why,time){const h=heldOf(book()).find(h=>h.mint===mint);if(h&&(time===undefined||h.time===time))selling.set(mint,{at:now(),why,time:h.time});},
    // Every second: carry out a sale at a live price (it waits for one 15 seconds), and note which votes became a trade.
    async act(){
      for(const p of st.picks.slice(-10))if(!p.bought&&heldOf(book()).some(h=>h.mint===p.mint&&h.time>=p.at&&h.time-p.at<=AGAIN)){p.bought=true;}
      if(!on()||!market?.status().up)return;
      for(const [mint,s] of selling){
        if(age(s.at)>SELL_MS||!heldOf(book()).some(h=>h.mint===mint&&h.time===s.time)){selling.delete(mint);continue;}
        const q=market.quote(mint);if(!q||now()-(q.priceAt??q.at)>12000)continue;
        if(await exitOnTrade(seat(book(),mint),q,on,WIDE,()=>s.why)){selling.delete(mint);save();}
      }
    }
  };
}
const nameOf=who=>VOTERS.find(x=>x.id===who)?.name??'An earlier model';
const mean=l=>l.reduce((n,x)=>n+x,0)/l.length,r1=x=>Math.round(x*10)/10;
// Which model was right: its yes against its no, only over trades that were really made. A difference counts when it is twice its own noise.
function scoreOf(who,done){
  const side=yes=>done.filter(d=>d.votes.some(v=>v.who===who&&v.yes===yes)).map(d=>d.pct),y=side(true),n=side(false),part=l=>({n:l.length,avg:l.length?r1(mean(l)):null});
  const noise=l=>{const m=mean(l);return l.reduce((a,x)=>a+(x-m)**2,0)/(l.length-1)/l.length;};
  const z=y.length<JUDGE||n.length<JUDGE?null:(mean(y)-mean(n))/Math.sqrt(noise(y)+noise(n)||1e-9);
  return {yes:part(y),no:part(n),say:z===null?`Too early to judge: it needs ${JUDGE} of each`:z>=2?'Its yes did clearly better than its no':z<=-2?'Its yes did clearly worse than its no':'No clear difference yet'};
}
// What the card shows.
export function brainView(state){
  const s=state.agent;if(!s)return null;
  const trades=closedTrades(state.paper.log),since=state.big?.since??0,done=[];
  for(const t of trades){if(t.in<since)continue;const p=s.picks.findLast(p=>p.mint===t.mint&&p.votes&&p.at<=t.in&&t.in-p.at<=AGAIN);if(p)done.push({pct:t.pct,votes:p.votes});}
  const say=p=>{
    if(!p.said)return Date.now()-p.at<WAIT?'deciding now':'no answer in time: the rules decided';
    const v=p.votes??[],yes=v.filter(x=>x.yes).length,said=v.filter(x=>typeof x.yes==='boolean').length,by=tally(v).by;
    return by?'The '+nameOf(by)+' said '+(p.buy?'buy':'no'):said?yes+' of '+said+' said buy':'no answer: the rules decided';
  };
  return {picks:s.picks.slice(-5).reverse().map(p=>({mint:p.mint,at:p.at,buy:p.buy??null,bought:!!p.bought,votes:(p.votes??[]).map(v=>({who:nameOf(v.who),yes:v.yes,why:v.why||(v.chance!=null?v.chance+'% sure':'')})),say:say(p)})),
    models:VOTERS.map(v=>({name:v.name,job:v.id,...scoreOf(v.id,done)}))};
}
