// The bot's status in plain words, for the box on top of the Desk. Pure code: it only rewrites what the worker already said.
const sentence=t=>{const s=t.trim();return s&&s[0].toUpperCase()+s.slice(1)+(/[.!?]$/.test(s)?'':'.');};
const NO_BUY=[ // what the scan answered -> the short reason (counted per day) and the sentence on the Desk
  [/^Paper safety: (.+?) — no buy/,m=>m[1],m=>'A coin passed the buy rules but not the safety check: '+m[1]+'. No buy.'],
  [/^Review blocked entry/,()=>'the AI said no',()=>'A coin passed the buy rules, but the AI said no.'],
  [/^The AI gave no full answer/,()=>'the AI\'s answer was cut off',()=>'A coin passed the buy rules, but the AI\'s answer was cut off. No buy.'],
  [/^Quote changed/,()=>'price moved before the buy',()=>'A coin fitted, but its price moved before the buy. No buy.'],
  [/^No buy and sell quote/,()=>'no price offer came back',()=>'A coin fitted, but no price offer came back for it. No buy.'],
  [/^Quote does not match/,()=>'the price offer was too far off',()=>'A coin fitted, but the price offer was too far off. No buy.'],
  [/^Price too old/,()=>'price too old',()=>'A coin fitted, but its price was too old to trust. No buy.'],
  [/^Coin was sold at a loss/,()=>'sold at a loss in the last hour',()=>'The only coin that fits was sold at a loss less than 60 minutes ago. No buy.'],
  [/^Prices down/,()=>'no live prices coming in',()=>'Live prices are not coming in, so no new buys. It tries again by itself.'],
  [/^Feed down/,()=>'no live trades coming in',()=>'Live trades are not coming in, so no new buys. It connects again by itself.'],
  [/^Small-coin buying is off/,()=>'small-coin buying is switched off',()=>'Small-coin buying is switched off until a rule passes its test. The other practices go on.'],
  [/^Paused: (\d+) stops/,m=>'waiting after '+m[1]+' stops',m=>'It had '+m[1]+' stops within an hour, so it waits an hour before the next buy.'],
  [/^Limit reached/,()=>'money or day limit reached',()=>'The money or day limit is reached: no new buys for now.']];
const matched=t=>{for(const [re,why,say] of NO_BUY){const m=re.exec(t);if(m)return {why:why(m),say:say(m)};}return null;};

export function plainStatus({running=false,message='',aiWhy='',asking=false,rules=null,held=0}={}){
  const m=String(message??'');let t;
  if(!running)return 'Stopped. '+(!m||/^(Paused|Ready|Stopped|Scanning|Watching|Holding)/.test(m)||matched(m)?'Press the round button to start.':sentence(m));
  if(asking)return 'Running. Asking the AI about a coin.';
  const ai=aiWhy?' No buys now: '+sentence(aiWhy)+(/no key on the server/.test(aiWhy)?' A key typed on the Desk is lost at every restart: save it in Render as OPENROUTER_API_KEY.':''):'',n=/^Watching (\d+) pairs/.exec(m),no=matched(m);
  if(n)t='Checking '+n[1]+(n[1]==='1'?' coin.':' coins.')+(ai?'':' None fit the buy rules yet.')+(held&&rules?.hold>1?' It holds '+held+' of '+rules.hold+' coins.':'');
  else if(no)t=ai&&/^Review/.test(m)?'A coin passed the buy rules, but the AI could not be asked.':no.say;
  else if(m==='Holding')t=(held>1?'Holding '+held+' coins'+(held>=rules?.hold?', no place for more':'')+'.':'Holding a coin.')+(rules?(held>1?' Each one sells':' It sells')+' by itself at +'+rules.takeProfitPct+'%, at −'+rules.stopLossPct+'% or after '+Math.round(rules.timeMs/60000)+' minutes.'+(rules.tp2Pct?' A coin over $'+rules.splitOver/1000+'k sells half at +'+rules.takeProfitPct+'% (TP1) and the rest at +'+rules.tp2Pct+'% or back at the buy price (TP2).':''):'');
  else if(/^STUCK POSITION/.test(m))t=(held>1?'A coin it holds':'The coin it holds')+' has no price right now, so it cannot be sold yet. New buys wait.';
  else if(/^Data unavailable/.test(m))t='Price data did not answer. It tries again in a few seconds.';
  else if(/^Scanning/.test(m))t='Looking for coins.';
  else if(/^Buy: /.test(m))t='It just bought a coin.';
  else if(/^Sell(?: on trade)?: TP1$/.test(m))t='It just sold half (TP1).';
  else if(/^Sell(?: on trade)?: even$/.test(m))t='It just sold the rest at the buy price.';
  else if(/^Sell(?: on trade)?: /.test(m))t='It just sold: '+m.replace(/^Sell(?: on trade)?: /,'')+'.';
  else t=sentence(m);
  return 'Running. '+t+(m.includes(aiWhy)&&aiWhy?'':ai);
}
// Which buy rule stops the coins on this scan: how many are left after each rule, in the order the rules are read.
export function rulesLine(rows,r){
  const n=x=>Number.isFinite(x)?x:0,k=x=>'$'+(x>=1e6?x/1e6+'M':x/1000+'k');let left=rows.filter(q=>n(q.price)>0);
  if(!left.length)return 'Buy rules now: No coins with a price yet';
  const out=[left.length+(left.length===1?' coin':' coins')];
  for(const [say,ok] of [['in the '+k(r.capMin)+' to '+k(r.capMax)+' size',q=>q.cap>=r.capMin&&q.cap<=r.capMax],['with 15 buys',q=>q.buys>=15],['with '+r.buyRatio+' buys for each sell',q=>q.buys>=r.buyRatio*q.sells],
    [r.maxRise?'up '+r.maxRise+'% or less':'going up',q=>q.change>0&&(!r.maxRise||q.change<=r.maxRise)],['with $500 traded',q=>q.volume>=500]]){left=left.filter(ok);out.push(left.length+' '+say);if(!left.length)break;}
  return 'Buy rules now: '+out.join(' → ')+(left.length?' (the price must also be higher than on the last scan)':'');
}
// How often each reason stopped a buy today. `w` is one small object: {day, n:{reason: times}}.
export function countWhy(w,message,day,aiWhy=''){
  if(w.day!==day){w.day=day;w.n={};}
  const no=matched(String(message??''));
  const why=no&&(aiWhy&&/^Review/.test(message)?'the AI could not be asked':no.why);
  if(why)w.n[why]=(w.n[why]??0)+1;
}
export function whyLine(w,day){
  const top=w?.day===day?Object.entries(w.n).sort((a,b)=>b[1]-a[1]).slice(0,4):[];
  return 'Why no buy today: '+(top.length?top.map(([k,n])=>k+' '+n+'×').join(' · '):'no coin got that far yet');
}
