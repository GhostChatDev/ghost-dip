// The Jupiter key and the "Set-up" card of the Desk. SERVER ONLY. No key is ever shown, logged, saved or sent to anyone but its own service.
import {ownerAddress} from './auth.mjs';

// The OpenRouter key as it was pasted: spaces, quotes, a line end, its own name or "Bearer" around it are copy slips. broken = what is left cannot be a key.
export function aiKeyOf(raw){
  let v=ownerAddress(raw),was;do{was=v;v=ownerAddress(v.replace(/^(OPENROUTER_API_KEY\s*[=:]|Bearer\s)/i,''));}while(v!==was);
  return {key:/^[\x21-\x7e]+$/.test(v)?v:'',broken:!!v&&!/^[\x21-\x7e]+$/.test(v)};
}

const HOST='https://api.jup.ag/',CHECK=HOST+'price/v3?ids=So11111111111111111111111111111111111111112';
// One place for JUPITER_API_KEY. `key` = cleaned (spaces, line ends and quotes around it go), or '' when there is none that can work.
// state(): 'unset', 'broken' (it cannot be a key), 'unknown' (not tried yet, or no answer), 'ok' or 'refused' (Jupiter said no).
export function jupiter({raw,api=(...a)=>fetch(...a)}={}){
  const clean=ownerAddress(raw),key=/^[\x21-\x7e]+$/.test(clean)?clean:'';
  let state=!clean?'unset':key?'unknown':'broken',offerAt=0,calls=[],aside=[]; // offerAt = when a price offer was last asked for
  const lately=(l,ms)=>{const now=Date.now();return l.filter(t=>t<=now&&now-t<ms);},count=side=>{if(side==='offer')return;if(side)aside=[...lately(aside,60000),Date.now()];else calls=[...lately(calls,60000),Date.now()];};
  const withKey=o=>({...o,headers:{...o?.headers,'x-api-key':key}}),no=r=>r.status===401||r.status===403;
  return {
    key,state:()=>state,offerAt:()=>offerAt>Date.now()?0:offerAt, // a clock that was set back
    recent:(all=false)=>lately(all?[...calls,...aside]:calls,10000).length, // questions to Jupiter in the last 10 s: without a key it takes about 5
   
    // For the paper bot's price offers. With a key Jupiter counts the calls of this account; without one it counts all calls that come
    // from the server's address. A key that is refused or busy must never stop the paper bot: the same question goes once without it.
    async fetch(url,o,side=false){ // side = for the test accounts: the coin finder does not stop for it. 'offer' = a price offer for market.mjs: Jupiter counts offers apart from questions (20 in 10 s, seen 2026-12-25), and market.mjs has its own limit, so they are not counted here
      if(!side&&String(url).startsWith(HOST+'swap/'))offerAt=Date.now();
      if(String(url).startsWith(HOST))count(side);
      if(!key||state==='refused'||!String(url).startsWith(HOST))return api(url,o);
      const r=await api(url,withKey(o));
      if(r.ok)state='ok';
      if(!no(r)&&r.status!==429)return r;
      count(side);const plain=await api(url,o);if(no(r)&&plain.ok)state='refused'; // a no to everybody says nothing about the key
      return plain;
    },
    // Does Jupiter know this key? Asks one price, never an order.
    async check(){
      if(!key)return;
      try{const r=await api(CHECK,withKey({redirect:'error',signal:AbortSignal.timeout(8000)}));if(r.ok)state='ok';else if(no(r))state='refused';}catch{/* no answer: not known yet */}
    }
  };
}

// Is it time to ask again? mins = minutes since the server started. Soon while the key is not known or refused, each hour while it works. A server
// armed for real money asks Jupiter nothing before the owner presses Start.
export const keyCheckDue=({state,mins,live,running})=>(state==='unknown'||state==='refused'||state==='ok'&&mins>0&&mins%60===0)&&(!live||running&&mins>0);

const usd=n=>(n<0?'-$':'$')+Math.abs(n).toFixed(2);
const add=name=>'In Render open ghost-dip-desk, tap Environment, add '+name+' with the '+({OWNER_WALLET:'address',DESK_PASSWORD:'password'}[name]??'key')+' as its value, then Save.';
const OWN='The limit you set is reached, but the full test (200 trades with a profit) is not passed.';
const PORTAL='https://developers.jup.ag/portal';
// What is ready and what is missing, for the owner. now: 'done', 'todo' (something to tap) or 'wait' (nothing to do yet).
// botWallet: 'ok', 'unset' or 'broken'. gate = the paper gate (botGate). Real money asks for nothing before the gate is open, so no wallet
// key lies on the server earlier than needed. real = 'usdc' or 'sol' while real money is switched on, held = a real coin or order is open.
// practice = how the practice account does with its own rules; other = that does not open real money (lock.mjs).
// noBuy = real USDC may only sell now (kill switch or daily loss limit). lowered = the owner's own number of trades (BOT_MIN_CLOSES), or null.
// aiFrom: 'server' (saved in Render), 'desk' (typed on the page), 'both' or null. aiWorks = OpenRouter has answered with this key. aiBroken = what
// Render holds cannot be a key. aiStatus = OpenRouter's last no. aiUsed = the AI review is on. pw: 'ok', 'unset' or 'short' (DESK_PASSWORD).
export function setupView({running,ownerSet,ownerWhy,pw,aiFrom,aiWhy,aiStatus=null,aiUsed=true,aiQuiet=false,aiWorks=false,aiBroken=false,jup,botWallet,tradingLive,gate,practice=null,lowered=null,real=null,held=false,noBuy=false}){
  const row=(id,now,name,say,todo,link,tag)=>({id,now,name,say,...(todo?{todo}:{}),...(link?{link}:{}),...(tag?{tag}:{})}); // tag = its own word on the page: something to do, but nothing is wrong
  const key={ok:['done','Works. The bot uses it to find busy new coins and for price offers.'],
    unset:['todo','Not set. The paper bot works without it, but with your own key Jupiter answers more reliably, so the bot finds more coins, and real money needs it.','Make a free key at Jupiter. '+add('JUPITER_API_KEY')],
    broken:['todo','What is saved cannot be a key: it has a space or a strange letter inside.','Copy the key again. '+add('JUPITER_API_KEY')],
    refused:['todo','Jupiter refused this key. The paper bot goes on without it.','Make a new key at Jupiter. '+add('JUPITER_API_KEY')],
    unknown:['wait','Saved. Jupiter has not answered yet, so it is not checked.']}[jup];
  const ai=!aiUsed?['done',aiQuiet?'The AI is off for practice trades: the rules decide by themselves, so they cost nothing. Real money would still ask it.':'The AI is off on this server: the bot trades by its rules only.']
    :!aiFrom&&aiBroken?['todo','What is saved in Render cannot be a key: it has a space or a strange letter inside.','Copy the key again. '+add('OPENROUTER_API_KEY')]
    :!aiFrom?['todo','Not set: the paper bot buys nothing without it.'+(real==='usdc'?' The real-money bot does not ask the AI.':''),add('OPENROUTER_API_KEY')]
      :aiWhy&&[401,403].includes(aiStatus)?['todo',aiWhy+'.','Make a new key at openrouter.ai. '+add('OPENROUTER_API_KEY')]
        :aiWhy&&aiStatus===402?['todo',aiWhy+'.','Add credit on openrouter.ai. The bot goes on by itself after that.']
          :aiFrom==='desk'?['todo',(aiWorks?'Your key is right and works. ':'Your key is in use. ')+(aiWhy?aiWhy+'. ':'')+'It was typed on this page, so it is lost when the server restarts.','To keep it for good: '+add('OPENROUTER_API_KEY'),aiWorks?'WORKS':'IN USE']
            :aiWhy?['wait',aiWhy+'.']
              :aiFrom==='both'?['done',(aiWorks?'Works. ':'')+'The key typed on this page is used now. After a restart the one saved in Render is used.']
                :['done',(aiWorks?'Works. ':'')+'Saved on the server.'];
  const other=practice?.other===true,closes=(other?practice:gate)?.closes??0,open=gate?.ok===true,passed=open&&closes>=200&&gate.net>0;
  const again=!real?'':held?' After a restart of the server, real money waits until you press Start.':' After a restart of the server, real money is off'+(running?' and the bot trades on paper.':'.'),kind=real==='sol'?'real SOL':'real USDC';
  const miss=[...(botWallet==='ok'?[]:['BOT_WALLET_SECRET ('+(botWallet==='broken'?'what is saved is not a valid key':'a new wallet only for the bot')+')']),
    ...(['ok','unknown'].includes(jup)?[]:['JUPITER_API_KEY']),...(ownerSet?[]:['OWNER_WALLET']),...(tradingLive?[]:['TRADING_MODE = live'])];
  return [
    running?row('server','done','Works in the background','The bot runs on the server, not on your phone. You can close this page: it goes on.'+again)
      :row('server','todo','Works in the background','The bot is stopped, and stays stopped also after a restart.','Press the round button. Then it runs on the server, also when you close this page.'),
    row('saved','done','Everything is saved','Trades, held coins, rules and followed wallets stay as they are when you leave and after a restart. On paper, Stop or Start stays too.'+again),
    ownerSet?row('owner','done','Your wallet','Set: only your wallet can press Start.'):row('owner','todo','Your wallet',(ownerWhy||'OWNER_WALLET is not set').replace(/\.?$/,'.'),add('OWNER_WALLET')),
    ...(pw?[pw==='ok'?row('password','done','Your password','Set: signing in needs your wallet and your password.')
      :row('password','todo','Your password',pw==='short'?'It works, but it is short.':'Not set: your wallet alone opens the desk.','Choose one of 8 or more letters and numbers that you use nowhere else. '+add('DESK_PASSWORD'))]:[]),
    row('ai',ai[0],'AI key',ai[1],ai[2],undefined,ai[3]),
    row('jupiter',key[0],'Jupiter key',key[1],key[2],key[2]&&PORTAL),
    passed?row('trades','done','Paper trades first',closes+' closed. The paper test is passed.')
      :row('trades','wait','Paper trades first',closes+' of 200 closed'+(other?' with the new rules':'')+', '+usd((other?practice:gate)?.net??0)+' after fees and AI cost. '+(closes<200?'Every trade is saved and used to learn.':'The test also needs a profit.')),
    real==='usdc'&&['unset','broken','refused'].includes(jup)?row('real','todo','Real money','ON (real USDC), but nothing can be bought or sold: the Jupiter key does not work.'+(held?' A coin or order is open.':''),add('JUPITER_API_KEY')+' Then press Start.')
    :real?!running&&held?row('real','todo','Real money','ON ('+kind+'), and a coin or order is open that nothing watches now.','Press Start, so that it can be sold by its rules.')
      :row('real','done','Real money',(running?noBuy?'ON ('+kind+'), but it buys nothing now: the kill switch or the daily loss limit is on. An open coin can still be sold.':'ON: the bot trades '+kind+' now.':'ON ('+kind+'), and stopped: no order is sent.')+' You can lose all of it.')
    :!open?row('real','wait','Real money',other?'Locked. Real money still has its old rules, and the practice has new ones now. Its rules must change first, and that is your decision.':'Locked. It opens after '+(lowered===null?'200 closed paper trades with a profit':lowered+' closed paper trades, the limit you set')+'. Nothing to set up before that.')
      :miss.length?row('real','todo','Real money',(lowered===null||passed?'The paper test is passed.':OWN)+' Still missing on the server:','In Render open ghost-dip-desk, tap Environment and add: '+miss.join(', ')+'.')
        :row('real','done','Real money',(lowered===null||passed?'':OWN+' ')+'Ready, and off until you switch it on in the Bot card. You can lose all of it.')
  ];
}
