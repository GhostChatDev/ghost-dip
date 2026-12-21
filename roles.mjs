// Five DeepSeek roles, one job each. Every role is the same model (DeepSeek V4.1 Flash 1214) with its own job and
// its own one-word answer. Code, not a model, places and sizes the order.
//   research  - searches the web for the coin (the only role that sees the coin's name and address)
//   decision  - is the buying broad and sustained enough to enter now?
//   risk      - is this entry inside the bot's limits (stake, stop, daily loss)?
//   execution - final go before the code places the order
//   exit      - are the exit rules (profit, stop, time) armed for this trade?
import {request} from './strategy.mjs';
export const MODEL='deepseek/deepseek-v4.1-flash-1214';
export const ROLES=[
  {id:'research',web:true,word:'CLEAR',job:'Research this Solana coin on the web. Answer CLEAR when you find no sign of a scam, rug pull, honeypot or fake team, and no serious red flag. Answer RISK when you find one or cannot tell.',send:'text'},
  {id:'decision',word:'BUY',job:'You decide on a Pump.fun momentum entry. Given USD market cap, five-minute buys, sells, percent change and USD volume, answer BUY only for sustained broad demand. Otherwise answer WAIT.',send:'numbers'},
  {id:'risk',word:'OK',job:'You are the risk check. The trade uses a $5 stake at most, an 8% stop loss and a $2 daily loss limit. Given the numbers, answer OK when the entry fits these limits, otherwise DENY.',send:'numbers'},
  {id:'execution',word:'GO',job:'You are the last check before the code places a paper order. Answer GO to place it, NO to skip. Every earlier step passed.',send:'numbers'},
  {id:'exit',word:'ARMED',job:'You check the exit plan: take profit at +20% over entry, stop loss at -8%, sell after 10 minutes. Answer ARMED when all three are set for this trade, otherwise HOLD.',send:'numbers'}
];
export const role=id=>ROLES.find(r=>r.id===id);
export const wordOf=id=>role(id).word;

// One call for one role. The real cost (usage.cost) is added to the AI allowance; an unknown cost throws so the
// caller can turn AI off. A failed or unclear answer is never a pass.
export async function ask(ai,id,input,key,save,api=fetch){
  const r=role(id);
  if(!key||ai.pending||!Number.isFinite(ai.spent)||ai.spent<0||ai.spent+0.01>0.10)return null;
  ai.pending={at:Date.now(),mint:input.mint,model:MODEL,role:id};save();
  const body={model:MODEL,max_tokens:160,messages:[
    {role:'system',content:r.job+' Answer with one word only: '+r.word+' or the opposite. No explanation.'},
    {role:'user',content:JSON.stringify(r.send==='text'?{name:input.name??'',address:input.mint}:{cap:input.cap,buys:input.buys,sells:input.sells,change:input.change,volume:input.volume})}
  ]};
  if(r.web)body.plugins=[{id:'web',max_results:2}];
  const data=await request('https://openrouter.ai/api/v1/chat/completions',{
    method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(body)
  },api);
  const cost=data.usage?.cost;
  if(!Number.isFinite(cost)||cost<0)throw Error('Unknown charge');
  ai.spent+=cost;
  const a=data.choices?.[0];
  const said=typeof a?.message?.content==='string'?a.message.content.trim().toUpperCase():'';
  const pass=a?.finish_reason==='stop'&&said===r.word&&ai.spent<=0.1;
  ai.log.push({...ai.pending,cost,input:data.usage.prompt_tokens,output:data.usage.completion_tokens,said:said.slice(0,20),pass});
  ai.pending=null;save();
  return pass;
}

// All five roles in order for one candidate. Stops at the first role that does not pass, so a no costs nothing more.
// Returns {pass, steps:[{role,pass,said}]}. A role that could not be asked (no key, cap reached) is a fail, never a pass.
export async function pipeline(ai,q,key,save,api=fetch){
  const steps=[];
  for(const r of ROLES){
    let pass=false,said='';
    try{pass=await ask(ai,r.id,q,key,save,api)===true;}catch(e){said=String(e.message||e).slice(0,40);if(ai.pending)throw e;}
    steps.push({role:r.id,pass,said:said||(pass?r.word:'no')});
    if(!pass)return {pass:false,steps};
  }
  return {pass:true,steps};
}
