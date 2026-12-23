// One scan cycle of the USDC bot. SERVER ONLY. It connects the shared entry/exit rules (strategy.mjs step) to the bot's own book
// (usdcbot.mjs). Order of work: settle the waiting order from the chain -> read the bot wallet's funds -> step() -> save.
// A refused order (limit, Jupiter, wrong swap) is never an error: it comes back as words in `text`. Nothing is sent twice.
import {step} from './strategy.mjs';
import {freshBot,swap,settleBot,botFunds,canBuyWith,BOT_LIMITS} from './usdcbot.mjs';

// ctx: {b, key, jupKey, rows, approve, refresh, running, save, api, feedUp}
export async function botCycle(ctx){
  const {b,key,jupKey,rows,approve,refresh,running,save,api=fetch,feedUp=true}=ctx;
  freshBot(b);
  if(b.pending){
    let r;
    try{r=await settleBot(b,key.address,api);}catch(e){return {text:'Order result could not be matched to the chain ('+e.message+'). Stopped for you to check.',funds:null,stop:true};}
    save();
    if(b.pending)return {text:'Waiting for the chain. No new order.',funds:null};
    if(r!=='filled'&&r!=='none')return {text:'Order '+r+'. Nothing was sent twice.',funds:null};
  }
  const funds=await botFunds(key.address,api); // null = node unreadable: no new buys, exits still run
  let refused=null;
  const order=async(q,side,why)=>{
    const r=await swap(b,{side,mint:q.mint,usd:side==='buy'?BOT_LIMITS.perTrade:undefined,reason:why,q},{key,jupKey,save,api,running});
    if(!r.ok)refused=r.why;
  };
  const text=await step(b,rows,approve,refresh,running,order,canBuyWith(funds),{usd:true,fresh:true,feedDown:!feedUp,
    newDay:freshBot}); // midnight may have passed while the balance was read: the whole day starts anew, not only its result
  save();
  return {text:refused?text+' · refused: '+refused:text,funds};
}
