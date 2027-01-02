// Test 70: the prices by the minute around each buy that fits the rule, from GeckoTerminal. Use: node prices.mjs OUTDIR SECONDS
import fs from 'node:fs';const [dir,secs]=[process.argv[2],Number(process.argv[3]??1800)],F=n=>dir+'/'+n,sleep=ms=>new Promise(r=>setTimeout(r,ms)),end=Date.now()+secs*1000;
const size=x=>(x.poolSol+x.hidden)*1e6/x.poolCoins,T=fs.readFileSync(F('trades.jsonl'),'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l)).filter(x=>x.k==='swap'&&x.buy&&x.sol>=1e8&&size(x)>=300&&size(x)<=20000).sort((a,b)=>a.t-b.t);
const have=new Set(fs.existsSync(F('prices.jsonl'))?fs.readFileSync(F('prices.jsonl'),'utf8').split('\n').filter(Boolean).map(l=>{const x=JSON.parse(l);return x.pool+x.from;}):[]),now=Date.now()/1000;let n=0,no=0;
// one question for each pool and each hour and a half in which a caller bought it
const jobs=new Map();for(const x of T){const l=jobs.get(x.pool)??[];if(!l.length||x.t>l.at(-1)+1500)l.push(x.t);jobs.set(x.pool,l);}
for(const [pool,l] of jobs)for(const t of l){if(have.has(pool+t)||t+3800>now||Date.now()>end)continue;
  for(let k=0;k<5;k++){const r=await fetch('https://api.geckoterminal.com/api/v2/networks/solana/pools/'+pool+'/ohlcv/minute?aggregate=1&limit=100&currency=token&token=base&before_timestamp='+(Math.floor(t/60)*60+5460),{headers:{accept:'application/json'},signal:AbortSignal.timeout(15000)}).catch(()=>null);
    if(r?.status===429){no++;await sleep(20000);continue;}const d=r?.ok?await r.json().catch(()=>null):null,c=d?.data?.attributes?.ohlcv_list;if(r&&!r.ok&&r.status!==429||Array.isArray(c)){fs.appendFileSync(F('prices.jsonl'),JSON.stringify({pool,from:t,c:(c??[]).map(x=>[x[0],x[4],x[5]]).reverse()})+'\n');n++;break;}await sleep(3000);}
  await sleep(2300);}
console.log('asked',n,'rested',no,'pools',jobs.size);process.exit();
