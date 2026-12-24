// The Jupiter key and the "Set-up" card of the Desk. SERVER ONLY. No key is ever shown, logged, saved or sent to anyone but its own service.
import {ownerAddress} from './auth.mjs';

const HOST='https://api.jup.ag/',CHECK=HOST+'price/v3?ids=So11111111111111111111111111111111111111112';
// One place for JUPITER_API_KEY. `key` = cleaned (spaces, line ends and quotes around it go), or '' when there is none that can work.
// state(): 'unset', 'broken' (it cannot be a key), 'unknown' (not tried yet, or no answer), 'ok' or 'refused' (Jupiter said no).
export function jupiter({raw,api=(...a)=>fetch(...a)}={}){
  const clean=ownerAddress(raw),key=/^[\x21-\x7e]+$/.test(clean)?clean:'';
  let state=!clean?'unset':key?'unknown':'broken';
  const withKey=o=>({...o,headers:{...o?.headers,'x-api-key':key}}),no=r=>r.status===401||r.status===403;
  return {
    key,state:()=>state,
    // For the paper bot's price offers. With a key Jupiter counts the calls of this account; without one it counts all calls that come
    // from the server's address. A key that is refused or busy must never stop the paper bot: the same question goes once without it.
    async fetch(url,o){
      if(!key||state==='refused'||!String(url).startsWith(HOST))return api(url,o);
      const r=await api(url,withKey(o));
      if(r.ok)state='ok';else if(no(r))state='refused';
      return no(r)||r.status===429?api(url,o):r;
    },
    // Does Jupiter know this key? Asks one price, never an order.
    async check(){
      if(!key)return;
      try{const r=await api(CHECK,withKey({redirect:'error',signal:AbortSignal.timeout(8000)}));if(r.ok)state='ok';else if(no(r))state='refused';}catch{/* no answer: not known yet */}
    }
  };
}

const usd=n=>(n<0?'-$':'$')+Math.abs(n).toFixed(2);
const add=name=>'In Render open ghost-dip-desk, tap Environment, add '+name+' with the '+(name==='OWNER_WALLET'?'address':'key')+' as its value, then Save.';
const PORTAL='https://developers.jup.ag/portal';
// What is ready and what is missing, for the owner. now: 'done', 'todo' (something to tap) or 'wait' (nothing to do yet).
// botWallet: 'ok', 'unset' or 'broken'. gate = the paper gate (botGate). Real money asks for nothing before the gate is open, so no wallet
// key lies on the server earlier than needed.
export function setupView({running,ownerSet,ownerWhy,aiFrom,aiWhy,jup,botWallet,tradingLive,gate}){
  const row=(id,now,name,say,todo,link)=>({id,now,name,say,...(todo?{todo}:{}),...(link?{link}:{})});
  const key={ok:['done','Works. The bot uses it for price offers.'],
    unset:['todo','Not set. The paper bot works without it, but with your own key Jupiter answers more reliably, and real money needs it.','Make a free key at Jupiter. '+add('JUPITER_API_KEY')],
    broken:['todo','What is saved cannot be a key: it has a space or a strange letter inside.','Copy the key again. '+add('JUPITER_API_KEY')],
    refused:['todo','Jupiter refused this key. The paper bot goes on without it.','Make a new key at Jupiter. '+add('JUPITER_API_KEY')],
    unknown:['wait','Saved. Jupiter has not answered yet, so it is not checked.']}[jup];
  const ai=aiFrom==='server'?aiWhy?['wait',aiWhy+'.']:['done','Saved on the server.']
    :aiFrom==='desk'?['todo','Typed on this page, so it is lost at the next restart.',add('OPENROUTER_API_KEY')]
      :['todo','Not set: without it the bot buys nothing.',add('OPENROUTER_API_KEY')];
  const closes=gate?.closes??0,open=gate?.ok===true;
  const miss=[...(botWallet==='ok'?[]:['BOT_WALLET_SECRET ('+(botWallet==='broken'?'what is saved is not a valid key':'a new wallet only for the bot')+')']),
    ...(['ok','unknown'].includes(jup)?[]:['JUPITER_API_KEY']),...(ownerSet?[]:['OWNER_WALLET']),...(tradingLive?[]:['TRADING_MODE = live'])];
  return [
    running?row('server','done','Works in the background','The bot runs on the server, not on your phone. You can close this page: it goes on.')
      :row('server','todo','Works in the background','The bot is stopped, and stays stopped also after a restart.','Press the round button. Then it runs on the server, also when you close this page.'),
    row('saved','done','Everything is saved','Trades, held coins, rules, followed wallets and Stop or Start stay as they are when you leave and after a restart.'),
    ownerSet?row('owner','done','Your wallet','Set: only your wallet can press Start.'):row('owner','todo','Your wallet',(ownerWhy||'OWNER_WALLET is not set').replace(/\.?$/,'.'),add('OWNER_WALLET')),
    row('ai',ai[0],'AI key',ai[1],ai[2]),
    row('jupiter',key[0],'Jupiter key',key[1],key[2],key[2]&&PORTAL),
    open?row('trades','done','Paper trades first',closes+' closed. The paper test is passed.')
      :row('trades','wait','Paper trades first',closes+' of 200 closed, '+usd(gate?.net??0)+' after fees and AI cost. '+(closes<200?'Every trade is saved and used to learn.':'It must be a profit before real money can open.')),
    !open?row('real','wait','Real money','Locked. It opens after 200 closed paper trades with a profit. Nothing to set up before that.')
      :miss.length?row('real','todo','Real money','The paper test is passed. Still missing on the server:','In Render open ghost-dip-desk, tap Environment and add: '+miss.join(', ')+'.')
        :row('real','done','Real money','Ready, and off until you switch it on in the Bot card. You can lose all of it.')
  ];
}
