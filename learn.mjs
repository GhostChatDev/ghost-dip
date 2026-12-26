// The journal and "What we learned" on the desk: the saved paper trades, read back in plain words.
// Pure code. It only READS the paper book, the rules-only book, the test books and the AI answers. It never changes a rule, a book or a
// setting, never calls the network, and no trading code loads it. A line that is broken or has no partner is left out, never guessed.
import {WIDE} from './bigrules.mjs';
import {sinceMove} from './lock.mjs';
import {RULES} from './strategy.mjs';
import {inPairs} from './held.mjs';

export const FIRST_LOOK=50,GOOD_LOOK=200; // closed trades before the first suggestion, and before one is called more than an early sign
const GROUP_MIN=20,HINT=2,CLEAR=3; // trades in a group before it is judged; how many times its own noise a difference must be
const NEWEST=30,MIN=60000,r6=n=>Number(n.toFixed(6)),plus=n=>Number.isFinite(n)&&n>0;
const good=f=>f?.mode==='paper'&&plus(f.time)&&plus(f.qty)&&plus(f.price)&&Number.isFinite(f.fee)&&f.fee>=0&&typeof f.mint==='string'&&!!f.mint;

// A closed trade is a buy and the sale of the whole position after it. pct = the profit in percent of the money put in.
function read(log){
  const closed=[];let open=null,opens=[];
  for(const f of inPairs(log)){
    if(f?.mode!=='paper')continue;
    if(!good(f)){open=null;opens=[];continue;}
    if(f.side==='buy'){open=f;opens.push(f);continue;}
    if(open&&f.side==='sell'&&f.mint===open.mint&&f.qty===open.qty){
      const cost=r6(open.qty*open.price+open.fee),back=r6(f.qty*f.price-f.fee),net=r6(back-cost);
      closed.push({mint:f.mint,in:open.time,out:f.time,held:f.time-open.time,cost,back,net,pct:r6(net/cost*100),fees:r6(open.fee+f.fee),why:f.reason,at:open.at??null});
    }
    open=null;opens=[];
  }
  return {closed,opens}; // opens = the buys with no sale yet
}
export const closedTrades=log=>read(log).closed;

// Each trade by the rules it was made with (r): small coins, the first rules for bigger ones, or those of today (bigrules.mjs).
const FIRST_BIG={takeProfitPct:15,stopLossPct:8,timeMs:7200000};
const whyText=(w,r)=>{const min=r.timeMs/MIN;return w==='profit'?'reached the +'+r.takeProfitPct+'% target':w==='stop'?'fell '+r.stopLossPct+'% (stop)':w==='time'?(min>=120?min/60+' hours':min+' minutes')+' were over'
  :w==='market cap'?'the coin grew past $'+RULES.exitCap/1000+'k':typeof w==='string'&&w?w:'no reason saved';};
const total=list=>({closed:list.length,wins:list.filter(t=>t.net>0).length,net:r6(list.reduce((n,t)=>n+t.net,0))});
// Mean and noise of the profit in percent, so a trade with more money in it does not weigh more.
function spread(list){
  const n=list.length,mean=n?list.reduce((a,t)=>a+t.pct,0)/n:0;
  return {n,mean,se2:n>1?list.reduce((a,t)=>a+(t.pct-mean)**2,0)/(n-1)/n:Infinity};
}
const score=(gap,se2)=>Math.abs(gap)<1e-6?0:se2>0?gap/Math.sqrt(se2):Math.sign(gap)*Infinity;
const pc=n=>(n<0?'-':'+')+Math.abs(n).toFixed(1)+'%';

const CAPS=[[0,11000,'under $11k'],[11000,30000,'$11k to $30k'],[30000,60000,'$30k to $60k'],[60000,150000,'$60k to $150k'],[150000,300000,'$150k to $300k'],[300000,500000,'$300k to $500k'],[500000,Infinity,'$500k to $1M']];
const RISES=[[-Infinity,15,'up less than 15%'],[15,40,'up 15% to 40%'],[40,100,'up 40% to 100%'],[100,Infinity,'up more than 100%']];
const bands=(list,key,set)=>set.map(([lo,hi,name])=>({name,list:list.filter(t=>Number.isFinite(t.at?.[key])&&t.at[key]>=lo&&t.at[key]<hi)})).filter(g=>g.list.length);

function groupsOf(closed,isNew){
  const exits=new Map();for(const t of closed){const k=whyText(t.why,isNew(t)),l=exits.get(k);if(l)l.push(t);else exits.set(k,[t]);}
  return [
    {id:'exit',title:'Why it sold',rows:[...exits].map(([name,list])=>({name,list})).sort((a,b)=>b.list.length-a.list.length)},
    {id:'cap',title:'Size of the coin when bought',rows:bands(closed,'cap',CAPS)},
    {id:'rise',title:'Price in the 5 minutes before the buy',rows:bands(closed,'change',RISES)}
  ].filter(g=>g.rows.length);
}
// Suggestions for the owner. Only from FIRST_LOOK closed trades on, and only when a difference is clearly bigger than its own noise.
function tipsOf(state,closed,groups){
  if(closed.length<FIRST_LOOK)return [];
  const tips=[],add=(text,s,n)=>tips.push({text,sure:closed.length>=GOOD_LOOK&&n>=FIRST_LOOK&&Math.abs(s)>=CLEAR}); // n = the trades behind it
  const all=spread(closed),whole=score(all.mean,all.se2);
  if(whole<=-HINT)add('The rules in use lose '+Math.abs(all.mean).toFixed(1)+'% a trade on average, after fees. Not ready for real money.',whole,all.n);
  // A group is held against all OTHER trades. Against zero, a bot that only loses its fees would be told to skip every kind of coin.
  for(const g of groups)if(g.id!=='exit')for(const r of g.rows){
    const x=spread(r.list),o=spread(g.rows.flatMap(q=>q===r?[]:q.list)),s=score(x.mean-o.mean,x.se2+o.se2);
    if(x.n>=GROUP_MIN&&o.n>=GROUP_MIN&&x.mean<0&&s<=-HINT)add('Coins '+(g.id==='cap'?'of ':'that were ')+r.name+' lost '+Math.abs(x.mean).toFixed(1)+'% a trade on average, clearly worse than the others ('+x.n+' trades). Maybe skip them.',s,x.n);
  }
  const since=Math.max(state.tests?.since,state.big?.since??0); // the same days for both: the account's count started again with its new rules
  if(Number.isFinite(since)){
    const mine=closed.filter(t=>t.in>=since),own=spread(mine);
    for(const [name,b] of Object.entries(state.tests.books??{})){
      const m=/^\+(\d+)\/-(\d+)$/.exec(name),list=closedTrades(b?.log).filter(t=>t.in>=since),x=spread(list),s=score(x.mean-own.mean,x.se2+own.se2);
      // Better per trade AND more money over the same days: a test book makes fewer trades when it holds its coins longer.
      if(m&&own.n>=GROUP_MIN&&x.n>=GROUP_MIN&&s>=HINT&&total(list).net>total(mine).net)
        add('Selling at +'+m[1]+'% or -'+m[2]+'% did better than the rule in use: '+pc(x.mean)+' against '+pc(own.mean)+' a trade.',s,Math.min(x.n,own.n));
    }
  }
  return tips;
}
// The AI answers by coin, so each trade finds its own.
function answers(log){
  const by=new Map();
  for(const x of Array.isArray(log)?log:[])if(typeof x?.mint==='string'&&Number.isFinite(x.at)&&typeof x.pass==='boolean'&&!x.cut){const l=by.get(x.mint);if(l)l.push(x);else by.set(x.mint,[x]);}
  return (mint,from,to)=>(by.get(mint)??[]).filter(x=>x.at>=from&&x.at<=to);
}
// Coins the AI said no to that the account without the AI bought at about the same time: what would have happened.
function refusedOf(state,asked){
  const list=[],rest=[];
  for(const t of closedTrades(state.rules?.log))(asked(t.mint,t.in-10*MIN,t.in+MIN).at(-1)?.pass===false?list:rest).push(t);
  if(!list.length)return null;
  // Judged against that account's other coins. Losing alone proves nothing: with fees most coins lose, whatever the AI said.
  const x=spread(list),o=spread(rest),s=score(x.mean-o.mean,x.se2+o.se2);
  return {...total(list),say:x.n<GROUP_MIN||o.n<GROUP_MIN?'Too few to judge the AI':s<=-HINT?'Did worse than the other coins: the AI helped':s>=HINT?'Did better than the other coins: the AI was wrong':'No clear difference yet'};
}
export function learnView(state){
  const first=state.big?.first??state.big?.since,isNew=t=>!(first!==undefined?t.in>=first:t.at?.cap>RULES.exitCap)?RULES:t.in<(state.big?.jumpFrom??state.big?.since)?FIRST_BIG:WIDE; // the rules it was bought with
  const {closed,opens}=read(state.paper?.log),recent=closedTrades(sinceMove(state)),asked=answers(state.ai?.log),groups=groupsOf(recent,isNew),tips=tipsOf(state,recent,groups),n=recent.length; // what we learn: from the rules in use only
  const aiOf=t=>{const l=asked(t.mint,t.in-10*MIN,Math.max(t.in+1000,Math.min(t.out,t.in+MIN)));return l.length?{yes:l.filter(x=>x.pass).length,no:l.filter(x=>!x.pass).length,cost:r6(l.reduce((a,x)=>a+(plus(x.cost)?x.cost:0),0))}:null;};
  const item=o=>({mint:o.mint,in:o.time,cost:r6(o.qty*o.price+o.fee),cap:o.at?.cap??null});
  const say=n<FIRST_LOOK?n+' of '+FIRST_LOOK+' trades for a first look. Too few to say what works: it can all be luck.'
    :(tips.length?'A first look at '+n+' trades.':'No difference is big enough yet to change a rule ('+n+' trades).')
      +(n<GOOD_LOOK?' It can still be luck: '+GOOD_LOOK+' trades give a better picture.':tips.some(t=>!t.sure)?' EARLY means that it can still be luck.':'');
  return {
    journal:{...total(closed),fees:r6(closed.reduce((a,t)=>a+t.fees,0)),
      open:opens.length?item(opens.at(-1)):null,opens:opens.map(item), // open = the newest one
      rows:closed.slice(-NEWEST).reverse().map(t=>({mint:t.mint,in:t.in,out:t.out,held:t.held,cost:t.cost,net:t.net,pct:t.pct,cap:t.at?.cap??null,why:whyText(t.why,isNew(t)),ai:aiOf(t)}))},
    learned:{closed:n,need:n<FIRST_LOOK?FIRST_LOOK:GOOD_LOOK,say,tips,refused:refusedOf(state,asked),
      groups:groups.map(g=>({id:g.id,title:g.title,rows:g.rows.map(r=>({name:r.name,...total(r.list)}))}))}
  };
}
