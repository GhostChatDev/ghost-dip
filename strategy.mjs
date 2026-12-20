const endpoint='https://api.dexscreener.com';
export const address=s=>typeof s==='string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
export const positive=x=>Number.isFinite(x)&&x>0;
export const day=()=>new Date().toISOString().slice(0,10);
export const book=cash=>({cash,daily:0,day:day(),pos:null,pending:null,log:[],seen:{},last:null});
export function rollover(b){if(b.day!==day()){b.day=day();b.daily=0;}}
export async function request(url,options={},api=fetch){
  const res=await api(url,{...options,redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw Error('Service unavailable');
  return res.json();
}
export async function scan(mints=[],api=fetch){
  if(!mints.length){
    const profiles=await request(endpoint+'/token-profiles/latest/v1',{},api);
    mints=profiles.filter(p=>p.chainId==='solana').map(p=>p.tokenAddress);
  }
  const ids=[...new Set(mints.filter(address))].slice(0,30);
  if(!ids.length)return [];
  const at=Date.now();
  const rows=await request(endpoint+'/tokens/v1/solana/'+ids.join(','),{},api);
  return rows.filter(r=>r.chainId==='solana'&&r.dexId==='pumpfun'&&ids.includes(r.baseToken?.address)&&
    r.quoteToken?.address==='So11111111111111111111111111111111111111112').map(r=>({
      mint:r.baseToken.address,cap:r.marketCap,price:Number(r.priceUsd),native:Number(r.priceNative),at,
      buys:r.txns?.m5?.buys,sells:r.txns?.m5?.sells,change:r.priceChange?.m5,volume:r.volume?.m5
    })).filter(valid);
}
export function valid(q){return address(q?.mint)&&positive(q.price)&&positive(q.cap)&&
  positive(q.at)&&Date.now()>=q.at&&Date.now()-q.at<12000;}
export function eligible(q){return valid(q)&&q.cap>=8000&&q.cap<=15000&&Number.isInteger(q.buys)&&q.buys>=15&&
  Number.isInteger(q.sells)&&q.sells>=0&&q.buys>=2*q.sells&&positive(q.change)&&q.change<=60&&positive(q.volume)&&q.volume>=500;}

export async function review(ai,q,key,save,api=fetch){
  if(!key||ai.pending||!Number.isFinite(ai.spent)||ai.spent<0||ai.spent+0.01>0.10)return false;
  const {cap,buys,sells,change,volume}=q;
  ai.pending={at:Date.now(),mint:q.mint};save();
  const data=await request('https://openrouter.ai/api/v1/chat/completions',{
    method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
    body:JSON.stringify({model:'deepseek/deepseek-v4.1-flash-1214',max_tokens:128,
      provider:{max_price:{prompt:1,completion:2,request:0}},
      messages:[{role:'system',content:'Veto risky Pump.fun momentum. Given USD cap, five-minute buys, sells, percent change and USD volume, return PASS only for sustained broad demand. Otherwise return SKIP. No explanation.'},
        {role:'user',content:JSON.stringify({cap,buys,sells,change,volume})}]})
  },api);
  const cost=data.usage?.cost;
  if(!Number.isFinite(cost)||cost<0)throw Error('Unknown charge');
  ai.spent+=cost;
  const answer=data.choices?.[0];
  const pass=answer?.finish_reason==='stop'&&answer.message?.content==='PASS'&&ai.spent<=0.1;
  ai.log.push({...ai.pending,cost,input:data.usage.prompt_tokens,output:data.usage.completion_tokens,pass});
  ai.pending=null;save();return pass;
}
function paper(b,q,side,reason){
  const buy=side==='buy',price=q.price*(buy?1.01:0.99);
  const gross=buy?Math.min(5,b.cash*0.1):price*b.pos.qty;
  const fee=gross*0.0225+0.02,qty=buy?(gross-fee)/price:b.pos.qty;
  if(!positive(qty)||!positive(gross))throw Error('Invalid fill');
  const time=Date.now();
  if(buy){b.cash-=gross;b.pos={mint:q.mint,time,qty,price,cost:gross};}
  else {b.cash+=gross-fee;b.daily+=gross-fee-b.pos.cost;b.last=q.mint;b.pos=null;}
  b.log.push({time,mode:'paper',side,mint:q.mint,qty,price,fee,reason});
}
export async function step(b,rows,approve,refresh,running,liveOrder=null){
  rollover(b);
  if(!running()||b.pending)return 'Stopped or pending';
  const order=(q,side,reason)=>liveOrder?liveOrder(q,side,reason):paper(b,q,side,reason);
  if(b.pos){
    const p=b.pos,q=rows.find(x=>x.mint===p.mint&&valid(x));
    if(!q)return 'No exit quote — inspect position';
    const net=liveOrder?(q.native*p.qty*0.96-p.cost)*q.price/q.native:q.price*p.qty*0.99*0.9775-0.02-p.cost;
    const reason=q.cap>=35000?'market cap':net>=50?'profit':q.price<=p.price*0.88?'stop':Date.now()-p.time>=600000?'time':null;
    if(reason){await order(q,'sell',reason);return 'Sell: '+reason;}
    return 'Holding';
  }
  if(liveOrder?b.daily<=-0.006||b.halted:!(b.cash>=10&&b.cash<10000&&b.daily>-2&&b.daily<200))return 'Limit reached';
  const candidates=rows.filter(q=>eligible(q)&&q.mint!==b.last&&q.price>b.seen[q.mint]?.price&&
    Date.now()-b.seen[q.mint].at<60000).sort((a,c)=>(c.buys-c.sells)-(a.buys-a.sells));
  b.seen=Object.fromEntries(rows.filter(valid).map(q=>[q.mint,{price:q.price,at:q.at}]));
  const q=candidates[0];if(!q)return `Watching ${rows.length} pairs`;
  if(!await approve(q)||!running())return 'Review blocked entry';
  const next=await refresh(q.mint);
  if(!running()||!eligible(next)||next.mint!==q.mint||next.price<q.price||next.price>q.price*1.02)return 'Quote changed';
  await order(next,'buy','rising momentum');return 'Buy: rising momentum';
}
