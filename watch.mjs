// What a visitor may watch when the owner has switched "Show my trades to visitors" on. SERVER ONLY.
// A list of what is shown, never of what is hidden: a field added to the desk later stays private by itself. No key is ever near this file.
// On paper: the paper trades. With real money on: the real trades of the bot instead, only those that are on the blockchain already, each with
// its receipt. Beside them the owner's public wallet address, and the address of the wallet the bot trades with.
import {b58dec} from './auth.mjs';

const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]??null]));
const list=x=>Array.isArray(x)?x:[],holds=n=>n?' and holds '+n+(n===1?' coin':' coins'):'';
const address=a=>typeof a==='string'&&a.length<=44&&b58dec(a)?.length===32?a:null;
const receipt=s=>typeof s==='string'&&/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(s)?s:null;
// The pool practice (pools.mjs), when there is one: its numbers and its coins.
const pools=p=>({...pick(p,['start','value','net','fees','price','costs','since','closed','running','tp1','tp2']),open:list(p.open).map(x=>pick(x,['mint','calm','half','since','value','fees','net','perDay'])),done:list(p.done).map(x=>pick(x,['mint','in','out','fees','price','cost','net','why']))});
// The same for the bet-on-a-fall practice (falls.mjs).
const falls=f=>({...pick(f,['since','stake','running','coins','can','n','wins','net','avg','avgWo3','other','need','verdict','skipped','void']),...(f.off?{off:true}:{}),open:list(f.open).map(x=>pick(x,['coin','at','src','waiting','net','pct'])),done:list(f.done).map(x=>pick(x,['coin','at','out','why','src','net','pct']))});

// The new-coin practice (newcoins.mjs): its numbers, its bets and the coins whose day comes next.
const newcoins=f=>({...pick(f,['since','stake','lev','running','day','coins','n','wins','net','tp1','tp2','avg','avgWo3','other','need','verdict']),next:list(f.next).map(x=>pick(x,['coin','at'])),open:list(f.open).map(x=>pick(x,['coin','at','half','net','pct'])),done:list(f.done).map(x=>pick(x,['coin','at','out','why','half','net','pct']))});

// The callout practice (callouts.mjs): its accounts and its last trades.
const callouts=f=>({...pick(f,['why','running','since','listening','calls','coins','need','days','stake']),rows:list(f.rows).map(x=>pick(x,['id','name','closed','wins','avg','avgWo3','net','open','verdict'])),done:list(f.done).map(x=>pick(x,['who','mint','out','net','pct','why']))});

// The volume-crash practice (crash.mjs).
const crash=f=>({...pick(f,['since','account','stake','running','n','wins','net','avg','avgWo3','need','missed','skipped','late','verdict']),open:list(f.open).map(x=>pick(x,['coin','at','late','net','pct'])),done:list(f.done).map(x=>pick(x,['coin','at','out','why','late','net','pct']))});

// The buyers' week practice (flow.mjs).
const flow=f=>({...pick(f,['since','day','running','days','net','account','need','reading','verdict']),up:list(f.up).map(x=>pick(x,['coin','usd'])),down:list(f.down).map(x=>pick(x,['coin','usd'])),recent:list(f.recent).map(x=>pick(x,['at','usd','pct']))});

// The follow-the-callers practice (callers.mjs). The callers' wallets are public; only the start of an address is shown.
const callers=f=>{const w=x=>({...x,who:typeof x.who==='string'?x.who.slice(0,4):null});return {...pick(f,['since','running','off','start','stake','n','net','judged','won','avg','noise','avgWoBest','late','beats','who','need','callers','verdict','skipped','covered','wallet','inCoins','watching','of','main','aside']),...(f.coins?{coins:list(f.coins).map(x=>pick(x,['mint','callers','sol','at']))}:{}),
  open:list(f.open).map(x=>w(pick(x,['mint','who','at','pct']))),done:list(f.done).map(x=>w(pick(x,['mint','who','out','pct','sol','tardy']))),feed:list(f.feed).map(x=>w(pick(x,['at','who','mint','buy','sol','why'])))};};

export function watchView(s,{wallet=null}={}){
  if(!s)return null;
  const base={viewer:'watch',wallet:address(wallet),...pick(s,['running','runFor','at'])},does='The bot is '+(s.running?'running':'stopped');
  const usdc=s.bot?.on===true;
  if(usdc||s.mode==='live'){
    const b=(usdc?s.bot:s.portfolio)??{},held=usdc?list(b.pos?[b.pos]:[]):list(s.positions);
    const coins=held.map(p=>({...pick(p,['mint','time','cost']),move:usdc?null:p.move??null,open:null}));
    return {...base,real:usdc?'USDC':'SOL',trader:address(usdc?b.address:s.liveWallet),...pick(b,['closed','wins','losses','net']),curve:list(b.curve),coins,
      trades:list(usdc?b.log:b.receipts).map(t=>({...pick(t,['time','side','mint']),amount:(usdc?t.usdc:t.sol)??null,pnl:t.pnl??null,signature:receipt(t.signature)})),
      say:'REAL money: these are real trades, each with its receipt on the blockchain. '+does+holds(coins.length)+'.'};
  }
  if(s.mode!=='paper')return null;
  const coins=list(s.positions).map(p=>({...pick(p,['mint','time','cost','price','move','open']),...(p.half?{half:true}:{})})); // half: taken at TP1
  return {...base,real:null,...pick(s,['cash','start','closed','wins','losses','today','open']),net:s.realized??null,curve:list(s.curve),coins,
    trades:list(s.learn?.journal?.rows).map(t=>pick(t,['mint','in','out','cost','net','pct','why'])),...(s.pools?{pools:pools(s.pools)}:{}),...(s.falls?{falls:falls(s.falls)}:{}),...(s.falls2?{falls2:falls(s.falls2)}:{}),...(s.newcoins?{newcoins:newcoins(s.newcoins)}:{}),...(s.flow?{flow:flow(s.flow)}:{}),...(s.callers?{callers:callers(s.callers)}:{}),...(s.crowd?{crowd:callers(s.crowd)}:{}),...(s.crash?{crash:crash(s.crash)}:{}),...(s.callouts?{callouts:callouts(s.callouts)}:{}),
    say:'This is practice money, not real money. '+does+(holds(coins.length)||(s.running?' and looks for a coin':''))+'.'};
}
// The value line of the paper account, without its trades and without the real-money bot.
export const watchGraph=p=>({viewer:'watch',...pick(p,['range','start','now','change','changePct','high','low','maxDrawdownPct']),points:list(p.points).map(x=>({t:x.t,total:x.total}))});
