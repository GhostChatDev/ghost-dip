// feed-check.mjs: 60 seconds on the REAL free feed. No trading, no book, no state file, no key. Prints what the feed stored.
// Run:  node feed-check.mjs            (or: node feed-check.mjs --seconds 90)
import {createFeed} from './feed.mjs';
import {startFeed,refreshSolUsd} from './net.mjs';

// Pure: turns what the feed holds into the lines we print. Tested with fake data (tests/feed-check.test.mjs).
export function summarize(feed,{stored,seconds,now=Date.now()}){
  const quotes=feed.quotes(now),st=feed.status(now);
  const ages=quotes.filter(q=>Number.isFinite(q.priceAt)).map(q=>(now-q.priceAt)/1000).sort((a,b)=>a-b);
  const pick=p=>ages.length?ages[Math.min(ages.length-1,Math.floor(p*ages.length))]:null;
  const inRange=quotes.filter(q=>q.cap>=8000&&q.cap<=15000);
  const refusals=feed.refusals();
  const refused=Object.values(refusals).reduce((a,n)=>a+n,0);
  const f=n=>n===null?'none':n.toFixed(1)+' s';
  const lines=[
    'Feed check · '+seconds+' s on the real feed · no trading',
    'Trades stored: '+stored+(seconds>0?' ('+(stored*60/seconds).toFixed(0)+' per minute)':''),
    'Refusals: '+refused+(refused?' · '+Object.entries(refusals).map(([k,v])=>k+': '+v).join(' · '):''),
    'Coins with a live price: '+quotes.length+' · price age newest '+f(pick(0))+' · median '+f(pick(0.5))+' · oldest '+f(pick(1)),
    'Coins in the $8k–15k range: '+inRange.length+(inRange.length?' · '+inRange.slice(0,5).map(q=>q.mint.slice(0,6)+'… $'+Math.round(q.cap)).join(', '):''),
    'Last stored trade: '+(st.tradeAge===null?'none':Math.round(st.tradeAge/1000)+' s ago')+' · portal '+(st.portal.up?'up':'DOWN '+st.portal.why)+' · rpc '+(st.rpc.up?'up':'DOWN '+st.rpc.why),
    'Verdict: '+(st.up?'Feed live':st.blind?'FEED BLIND: connected, but no trades':'FEED DOWN')+' · SOL price '+(st.solUsd?'$'+st.solUsd:'unknown (no USD prices)')
  ];
  return lines.join('\n');
}

async function main(){
  const i=process.argv.indexOf('--seconds'),seconds=i>0?Math.max(5,Number(process.argv[i+1])||60):60;
  const feed=createFeed();let stored=0;
  const link=startFeed(feed,{onTrade:()=>{stored++;},held:()=>null});
  await refreshSolUsd(feed);
  const tick=setInterval(()=>link.sync(),3000);
  console.log('Watching the real feed for '+seconds+' s. Nothing is bought or saved.');
  await new Promise(r=>setTimeout(r,seconds*1000));
  clearInterval(tick);
  console.log(summarize(feed,{stored,seconds}));
  link.stop();
  process.exit(0);
}
if(import.meta.url===new URL('file://'+process.argv[1]).href)main();
