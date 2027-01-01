// Records every trade on pump.fun's launch curve, of every coin, from Solana's public log stream; and every launch from PumpPortal's free one.
// Use: NODE_USE_ENV_PROXY=1 node curverec.mjs OUT.jsonl MINUTES     Nothing is signed, sent or bought.
// Lines: ["n",ms,mint,creator,first buy in SOL]   ["t",ms,mint,1 buy/0 sell,SOL,tokens,SOL in the curve (virtual),wallet,fee bps,creator fee bps,1 = printed by pump.fun itself,tokens in the curve (virtual)]
// There are several kinds of curve, some priced in another coin. The classic one has SOL x tokens = 30 x 1.073 billion: curve.py keeps only that one   ["gap",ms,seconds without a stream]
import fs from 'node:fs';
import {b58encode,PUMP_ID,TRADE_DISC} from '../../pumplogs.mjs';
const [,,OUT,MIN]=process.argv,out=fs.createWriteStream(OUT,{flags:'a'}),end=Date.now()+MIN*60000,seen=new Map();
let last=Date.now(),trades=0,news=0,drops=0;const put=x=>out.write(JSON.stringify(x)+'\n');
const disc=Buffer.from(TRADE_DISC,'hex');
function logs(id){
  if(Date.now()>end)return;const w=new WebSocket('wss://api.mainnet-beta.solana.com');let done=false,beat=Date.now();
  const again=()=>{if(done)return;done=true;clearInterval(watch);drops++;try{w.close();}catch{}setTimeout(()=>logs(id),1500+Math.random()*1500);};
  const watch=setInterval(()=>{if(Date.now()-beat>8000)again();},2000);
  w.onopen=()=>w.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'logsSubscribe',params:[{mentions:[PUMP_ID]},{commitment:'confirmed'}]}));
  w.onerror=again;w.onclose=again;
  w.onmessage=e=>{
    beat=Date.now();const v=JSON.parse(e.data).params?.result?.value;if(!v||v.err||seen.has(v.signature))return;
    let any=false;const stack=[];
    for(const l of v.logs){
      const m=/^Program (\w{32,44}) (invoke|success|failed)/.exec(l);if(m){if(m[2]==='invoke')stack.push(m[1]);else stack.pop();continue;}
      if(!l.startsWith('Program data: vdt/'))continue; // the first bytes of a trade event, in base64
      const b=Buffer.from(l.slice(14),'base64');if(b.length<113||!b.subarray(0,8).equals(disc))continue;
      if(!any){any=true;const t=Date.now();if(t-last>3000)put(['gap',t,Math.round((t-last)/1000)]);last=t;}
      const n=o=>Number(b.readBigUInt64LE(o)),bps=o=>b.length>=o+8?n(o):null;trades++;
      put(['t',beat,b58encode(b.subarray(8,40)),b[56],n(40)/1e9,n(48)/1e6,n(97)/1e9,b58encode(b.subarray(57,89)),bps(161),bps(209),stack.at(-1)===PUMP_ID?1:0,n(105)/1e6]);
    }
    if(any){seen.set(v.signature,beat);if(seen.size>40000)for(const k of seen.keys()){seen.delete(k);if(seen.size<20000)break;}}
  };
}
function portal(){
  if(Date.now()>end)return;const w=new WebSocket('wss://pumpportal.fun/api/data');let done=false;const again=()=>{if(!done){done=true;setTimeout(portal,3000);}};
  w.onopen=()=>w.send(JSON.stringify({method:'subscribeNewToken'}));w.onerror=again;w.onclose=again;
  w.onmessage=e=>{const x=JSON.parse(e.data);if(x.txType==='create'&&x.pool==='pump'){news++;put(['n',Date.now(),x.mint,x.traderPublicKey,x.solAmount??null]);}};
}
logs(1);setTimeout(()=>logs(2),5000);portal(); // two log streams: when one drops the other goes on
setInterval(()=>{console.log(new Date().toISOString().slice(11,19),'trades',trades,'launches',news,'reconnects',drops);if(Date.now()>end){out.end(()=>process.exit(0));}},30000);
