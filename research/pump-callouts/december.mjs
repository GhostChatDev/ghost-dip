// Test 70: reads what the callers did, from the chain, whole days, the newest first. Use: node december.mjs OUTDIR SECONDS   (NODE_USE_ENV_PROXY=1 behind a proxy)
// It asks the public server about 1 list and 2 transactions a second, and waits when it is told to.
import fs from 'node:fs';import {swapsIn} from '../../callers.mjs';import {parseLogs} from '../../pumplogs.mjs';
const [dir,secs]=[process.argv[2],Number(process.argv[3]??3000)],URL='https://api.mainnet-beta.solana.com',W=JSON.parse(fs.readFileSync(new globalThis.URL('../../callers.json',import.meta.url))).wallets,sleep=ms=>new Promise(r=>setTimeout(r,ms)),end=Date.now()+secs*1000,DAY=86400;
fs.mkdirSync(dir,{recursive:true});const F=n=>dir+'/'+n,have=new Set(fs.existsSync(F('read.txt'))?fs.readFileSync(F('read.txt'),'utf8').split('\n'):[]);let until=0,refused=0;
async function ask(m,p){for(let k=0;k<8&&Date.now()<end;k++){while(Date.now()<until)await sleep(200);try{const r=await fetch(URL,{method:'POST',signal:AbortSignal.timeout(15000),headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:m,params:p})});if(r.status===429){refused++;until=Date.now()+Math.min(10000,1000*Number(r.headers.get('retry-after')??3))*.5;await sleep(500);continue;}const d=await r.json();if(!d.error)return d.result;}catch{await sleep(1000);}}return undefined;}
// 1. the lists
const L=fs.existsSync(F('lists.json'))?JSON.parse(fs.readFileSync(F('lists.json'))):{};
// cut[w] = the list goes on further back than its 1,000 newest (failed ones are on it too, so they count here)
const cut=fs.existsSync(F('cut.json'))?JSON.parse(fs.readFileSync(F('cut.json'))):{};
const left=W.filter(w=>!L[w]);let c=0;
await Promise.all(Array.from({length:4},async()=>{while(left.length&&Date.now()<end){const w=left.shift(),a=Date.now(),l=await ask('getSignaturesForAddress',[w,{limit:1000}]);if(!l)continue;L[w]=l.filter(x=>!x.err).map(x=>[x.signature,x.blockTime,x.slot]);cut[w]=l.length>=1000;if(++c%20===0){console.log('lists',c,'refused',refused);fs.writeFileSync(F('lists.json'),JSON.stringify(L));}await sleep(Math.max(0,4000-(Date.now()-a)));}}));
fs.writeFileSync(F('lists.json'),JSON.stringify(L));
const open=Object.keys(L).filter(w=>L[w].length&&cut[w]===undefined);
await Promise.all(Array.from({length:3},async()=>{while(open.length&&Date.now()<end){const w=open.shift(),l=await ask('getSignaturesForAddress',[w,{limit:1,before:L[w].at(-1)[0]}]);if(l)cut[w]=l.length>0;await sleep(3000);}}));
fs.writeFileSync(F('cut.json'),JSON.stringify(cut));console.log('lists that go on further back',Object.values(cut).filter(Boolean).length,'complete',Object.values(cut).filter(x=>x===false).length);
const now=Math.floor(Date.now()/1000),today=Math.floor(now/DAY),quiet=Object.entries(L).filter(([,l])=>{if(!l.length)return false;const d=Math.max(.5,(now-l.at(-1)[1])/DAY);return l.length/d<=300;});
console.log('lists',Object.keys(L).length,'wallets not flooded',quiet.length);
// 2. the transactions, day by day; a wallet whose list does not reach back to a day is left out of that day
for(let day=today;day>today-31&&Date.now()<end;day--){
  const jobs=quiet.filter(([w,l])=>cut[w]===false||l.at(-1)[1]<day*DAY).flatMap(([w,l])=>l.filter(x=>Math.floor(x[1]/DAY)===day).map(x=>[w,...x])).filter(j=>!have.has(j[1]+j[0]));
  console.log(new Date(day*DAY*1000).toISOString().slice(0,10),'to read',jobs.length);let n=0,sw=0,none=0;const empty=new Map(),todo=jobs.sort((a,b)=>b[2]-a[2]);
  await Promise.all(Array.from({length:6},async()=>{while(todo.length&&Date.now()<end){const [w,sig,t,slot]=todo.shift();const a=Date.now(),x=await ask('getTransaction',[sig,{encoding:'json',commitment:'confirmed',maxSupportedTransactionVersion:1}]);if(x===undefined){todo.push([w,sig,t,slot]);continue;}
    if(x===null){const k=(empty.get(sig)??0)+1;empty.set(sig,k);if(k<4){todo.push([w,sig,t,slot]);await sleep(1000);continue;}none++;} // the server does not know it: asked 4 times
    if(++n%500===0)console.log('  read',n,'trades',sw,'refused',refused,new Date().toISOString().slice(11,19));
    const out=[];for(const s of swapsIn(x?.meta?.logMessages))if(s.who===w)out.push({k:'swap',t,slot,...s});for(const c of parseLogs(x?.meta?.logMessages??[],sig).trades)if(c.wallet===w)out.push({k:'curve',t,slot,who:w,mint:c.mint,buy:c.side==='buy',sol:c.sol*1e9});
    for(const o of out){sw++;fs.appendFileSync(F('trades.jsonl'),JSON.stringify(o)+'\n');}fs.appendFileSync(F('read.txt'),sig+w+'\n');await sleep(Math.max(0,2700-(Date.now()-a)));}}));
  console.log('  read',n,'trades',sw,'left',todo.length,'never answered',none,'refused',refused);if(!todo.length)fs.appendFileSync(F('days.txt'),day+'\n');
}
process.exit();
