// The Goal card: what the owner works towards, one step after the other. Pure code: it only reads numbers, changes no rule and opens no lock.
// The goal is the same as the lock on real money (liveGate in strategy.mjs): 200 closed paper trades with a profit after fees and AI cost.
import {FIRST_LOOK} from './learn.mjs';

export const GOAL=200;
const DAY=864e5,num=(x,or=0)=>Number.isFinite(x)?x:or,usd=n=>(n<0?'-':'+')+'$'+Math.abs(n).toFixed(2);
// At the pace of the last 7 days: how many days to go. Null with fewer than 5 trades in that time: that says nothing.
function daysLeft(times,left,now){
  const week=times.filter(t=>t<=now&&now-t<7*DAY);if(week.length<5||left<=0)return null;
  return Math.ceil(left*Math.min(7*DAY,Math.max(DAY,now-times[0]))/DAY/week.length);
}
// asked = questions to the AI so far. closes, net = the closed paper trades and their profit after fees and AI cost. times = when each one closed,
// oldest first. open = the lock on real money is open. lowered = the owner's own number of trades (BOT_MIN_CLOSES), or null.
// aiWhy, aiStatus = why the AI cannot be asked now, as on the Set-up card. real = 'usdc' or 'sol' while real money is on. fits = real money trades by the rules that were tested. armed = the server
// has all that real money needs. A step that was reached carries its time (at): the page writes the day by the owner's own clock.
export function goalsView({running,aiFrom,aiWhy='',aiStatus=null,aiUsed=true,asked,closes,net,times,open=false,lowered=null,real=null,armed=false,fits=true,small=true,now=Date.now()}){
  const n=Math.max(0,num(closes)),sum=num(net),at=(Array.isArray(times)?times:[]).filter(Number.isFinite),passed=n>=GOAL&&sum>0;
  // The real USDC bot does not ask the AI. A refused key and no credit need the owner; the day limit and a busy AI end by themselves.
  const needs=aiUsed&&real!=='usdc',stuck=!needs?'':!aiFrom?'It needs an AI key: see the Set-up card.':aiWhy&&[401,402,403].includes(aiStatus)?aiWhy+'. See the Set-up card.':'';
  const idle=real?' While real money is on, no new paper trades are made.':!running?' The bot is stopped, so nothing is added now.':stuck?' Nothing is added until the AI works.':!small?' New small-coin buys are switched off (SMALL_BUYS in Render), so nothing is added now.':'';
  const days=idle?null:daysLeft(at,GOAL-n,now),goal='The goal stays '+GOAL+' trades with a profit.',lose=' You can lose all of it.';
  const list=[
    ['ready','The bot is ready',!!running&&!stuck,'It runs on the server'+(needs&&aiWhy?'. '+aiWhy+'.':' and has what it needs.'),!running?'Press the round button to start it.':stuck],
    ...(aiUsed?[['ai','The AI checks its first coin',num(asked)>0,'Done.','It waits for a coin that fits every rule. That may take a few hours: most new coins are not good enough.']]:[]),
    ['first','The first finished trade',n>=1,'Reached.','The bot has to buy a coin and sell it again.',1],
    ['lessons',FIRST_LOOK+' trades: the first lessons',n>=FIRST_LOOK,'Reached.',n+' of '+FIRST_LOOK+'. Then the card "What we learned" can say what works and what does not.',FIRST_LOOK],
    ['trades',GOAL+' trades: a real test',n>=GOAL,'Reached.',n+' of '+GOAL+'. Fewer trades can be luck.',GOAL],
    ['profit','A profit after all costs',passed,usd(sum)+' after fees and AI cost.',n>=GOAL?usd(sum)+' after '+n+' trades. The rules must get better first.':'Now '+usd(sum)+' after fees and AI cost. It counts at '+GOAL+' trades.'],
    // Only this step speaks of the lock: the private link does not get it.
    ['real','You may switch on real money',passed&&(fits||!!real),
      real?'Real money is ON now.'+lose:armed?'Only you can do it, in the Bot card. Start small: you can lose all of it.':'The test is passed. Something is still missing for real money: see the Set-up card.'+lose,
      real?'Real money is ON now, but the goal of '+GOAL+' trades with a profit is not reached.'+lose
        :!fits&&!open?'Real money stays locked: it still has its old rules, and these trades are by new ones. Its rules must change first.'
        :lowered===null&&open?'The lock is already open from your earlier trades with small coins. The rules in use now have not passed the test yet.'+lose
        :lowered===null?'Real money stays locked until then. Practice money cannot be lost, real money can.'
          :open?'You set your own limit of '+lowered+' trades, so the lock is open already. '+goal
            :'Your own limit opens the lock after '+lowered+' trades, also without a profit. '+goal]
  ];
  let next=false;
  const steps=list.map(([id,name,ok,done,todo,k])=>{const state=ok?'done':next?'later':'next';if(!ok)next=true;return {id,name,now:state,say:ok?done:todo,...(ok&&k&&at.length>=k?{at:at[k-1]}:{})};});
  return {have:Math.min(n,GOAL),need:GOAL,steps,
    say:passed?'Goal reached: '+n+' trades and '+usd(sum)+' after all costs. What worked with practice money may still lose with real money.'
      :n>=GOAL?n+' trades are finished, but without a profit.'+(idle||' The bot goes on with practice money.')
        :n+' of '+GOAL+' trades finished.'+(idle||(days===null?'':days>365?' At the pace of the last days it takes more than a year.':' At the pace of the last days: about '+days+' day'+(days===1?'':'s')+' to go.'))};
}
