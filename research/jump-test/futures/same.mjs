// The practice's own code (newcoins.mjs) over 2025 and 2026, day by day, against the bets of test 44. First export.py, then: node same.mjs FOLDER
import {readFileSync} from 'node:fs';
import {createNewCoins,newCoinsView,NEWC} from '../../../newcoins.mjs';
const D=JSON.parse(readFileSync(process.argv[2]+'/days.json')),T=JSON.parse(readFileSync(process.argv[2]+'/bets0.json')),DAY=86400000,H=3600000;
const rule={...NEWC,from:Date.UTC(2025,0,1),gapMs:0,perTick:5000,settleMs:0},state={};let t=Date.UTC(2026,11,3);
const all=[];const bot=createNewCoins({state,rule,now:()=>t,wait:async()=>{},pick:()=>.5,names:async()=>Object.keys(D),first:async c=>D[c].first*DAY,day:async(c,d)=>c==='BTCUSDT'?[[d,1,1,1,1,1]]:D[c]?.days[d/DAY]??null});
let seen=0;while((state.newcoins?.day??0)<Date.UTC(2026,11,1)){await bot.tick();const B=state.newcoins;for(const b of B.done.slice(0,B.n-seen).reverse())all.push(b);seen=B.n;}
const cost=NEWC.fee+NEWC.funding+NEWC.fixed/NEWC.stake,mine=new Map(all.map(b=>[b.coin,b])),test=new Map(T.map(x=>[x[0],x]));
let same=0,hour=0,worst=0;for(const [c,b] of mine){const x=test.get(c);if(!x)continue;same++;if(x[1]*H===b.at)hour++;worst=Math.max(worst,Math.abs(b.pct/100+cost-x[2]));}
const p=all.map(b=>b.pct),v=newCoinsView(state,true,rule);console.log('practice code:',all.length,'finished bets, won',(100*all.filter(b=>b.net>0).length/all.length).toFixed(1)+'%, average',(p.reduce((a,b)=>a+b)/p.length).toFixed(2)+'%, TP1',v.tp1,'TP2',v.tp2,'worst',Math.min(...p).toFixed(1)+'%','money $'+v.net.toFixed(0));
console.log('test:',T.length,'bets; in both',same,', same hour',hour,', biggest difference in result',(100*worst).toFixed(4),'points; only here',[...mine.keys()].filter(c=>!test.has(c)),'; only in the test',[...test.keys()].filter(c=>!mine.has(c)));
