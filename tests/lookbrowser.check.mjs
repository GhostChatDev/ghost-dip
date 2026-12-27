// The look of the pages in a real browser: no zoom jump on a phone, text lined up, and colours a person can read in light and dark.
// Run by hand and before a push: node --test tests/lookbrowser.check.mjs (needs Playwright, like phonebrowser.check.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {desk,report} from '../desk.mjs';
import {book} from '../strategy.mjs';
import {learnView} from '../learn.mjs';
import {setupView} from '../setup.mjs';
import {gatherLine} from '../gather.mjs';
import {goalsView} from '../goals.mjs';
import {teamView} from '../team.mjs';
import {brainView} from '../brain.mjs';

let chromium;
try{({chromium}=await import('playwright'));}
catch{try{({chromium}=await import('/opt/ghost-check/node_modules/playwright/index.mjs'));}catch{throw Error('Playwright is missing: the look check needs it');}}
const KEY='test-admin-key-0123456789abcdef',coin='C'.repeat(44),t0=Date.now();
const books={since:t0-864e5,aiCost:0.0312,rows:['+20/-8','+30/-10','+40/-12','+80/-20'].map((name,i)=>({name,main:!i,closed:128*(i+1),wins:51*i,net:1.5-i,netAfterAi:[12.05,3.1,-4.25,-101.4][i],drop:2.5*i}))};
// 60 finished paper trades and one open one: the coins over $12k lose, so there is also a suggestion.
const jlog=Array.from({length:60},(_,i)=>{const at={cap:i%2?13500:9100,buys:31,sells:6,change:10+i,volume:4000},mint=String.fromCharCode(65+i%26).repeat(44),time=t0-(61-i)*12e5;
  return [{time,mode:'paper',side:'buy',mint,qty:100,price:.049,fee:.1,reason:'rising momentum',at},{time:time+15e4,mode:'paper',side:'sell',mint,qty:100,price:i%2?.041-i%4/1e3:.0621,fee:.13,reason:i%2?'stop':'profit'}];}).flat();
const learn=learnView({paper:{log:[...jlog,{...jlog[0],time:t0-6e4}]},rules:{log:jlog.slice(0,8)},ai:{log:jlog.filter(f=>f.at).map(f=>({at:f.time-3e3,mint:f.mint,pass:f.mint[0]<'C',cost:.004}))},tests:{since:0,books:{}}});
const setup=setupView({running:true,ownerSet:true,ownerWhy:'',aiFrom:'server',aiWhy:'',jup:'unset',botWallet:'unset',tradingLive:false,gate:{ok:false,closes:3,net:-1.2,reason:'Need 200 paper closes (have 3)'}});
const practice=gatherLine({n:1234,whole:800,day:'2020-01-01',today:5,since:1});
let extra={};
const snap=()=>({...extra,testBooks:books,learn,practice,setup,...report({...book(58.1),log:[{side:'buy',mint:coin,price:1e-5,qty:1e6,fee:0.12,time:t0-9e5,reason:'rising'},{side:'sell',mint:coin,price:1.2e-5,qty:1e6,fee:0.12,time:t0-6e5,reason:'take profit'}]},
  [{mint:coin,cap:11200,buys:31,sells:9,change:18,volume:2300,price:1.1e-5,priceAt:t0,at:t0}],null,null,[],[],null,[{mint:coin,role:'decision',said:'WAIT',pass:false,reason:'few buyers',cost:0.003,at:t0-6e4}],null,true,{spent:0.05,limit:0.5}),
  running:true,busy:false,message:'Scanning',plain:'Running. Checking 14 coins. None fit the buy rules yet.',whyNot:'Why no buy today: creator unknown 2×',runFor:3700,smart:{on:true,list:[{name:'A long wallet name of forty characters!!!',address:coin}],max:20},at:t0,ai:0.05,paperSafetyActive:true,safety:null,bot:null});
const history=()=>({points:Array.from({length:60},(_,i)=>({t:t0-(60-i)*6e4,total:55+Math.sin(i/6)})),start:55,now:56,change:1,changePct:1.8,high:56,low:54,maxDrawdownPct:3.4});
const PHONE={viewport:{width:390,height:844},isMobile:true,hasTouch:true},WIDE={viewport:{width:1280,height:800}};
const usdc={owner:null,wc:null,view:()=>({owner:true,jupiter:true,limits:{perTrade:1,perDay:5,slippageBps:100},spent:0,open:null,log:[]})};
const {server,url}=await desk(0,snap,()=>{},{hosted:true,adminKey:KEY,portfolio:history,usdc});
const browser=await chromium.launch();
test.after(async()=>{await browser.close();server.close();});
async function openDesk(options,{owner=true,details=true}={}){
  const ctx=await browser.newContext(options),page=await ctx.newPage();
  await page.goto(url+(owner?'#'+KEY:''),{waitUntil:'networkidle'});
  await page.waitForFunction(o=>document.getElementById('state').textContent.startsWith(o?'running':'private'),owner);
  if(details)await page.locator('#details').click();
  return page;
}
// An iPhone zooms the whole page in when a field with letters under 16px gets the focus, and stays zoomed in.
const small=()=>[...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]),select,textarea')]
  .filter(e=>parseFloat(getComputedStyle(e).fontSize)<16).map(e=>(e.id||e.name||e.tagName)+' '+getComputedStyle(e).fontSize);

test('Z1. no text field on the desk makes a phone zoom in, and a person can still zoom with two fingers',async()=>{
  const page=await openDesk(PHONE);
  assert.ok(await page.locator('.in').count()>=3);assert.deepEqual(await page.evaluate(small),[]);
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).touchAction),'manipulation','a double tap on a button does not zoom');
  assert.doesNotMatch(await page.locator('meta[name=viewport]').getAttribute('content'),/user-scalable|maximum-scale/);
  await page.context().close();
});
test('P1. the privacy text is folded away: the risk stays in sight, one tap shows the rest and one hides it again',async()=>{
  for(const owner of [true,false]){
    const page=await openDesk(PHONE,{owner,details:false}),b=page.locator('#legal summary'),words=()=>page.locator('#legal').innerText();
    assert.match(await words(),/Privacy[\s\S]*not financial advice[\s\S]*lose all/i);assert.doesNotMatch(await words(),/Terms of use\.|WalletConnect/);
    assert.ok((await b.boundingBox()).height>=44);assert.match(await b.innerText(),/see more/i);await b.tap();
    for(const re of [/Experimental project\./,/Privacy\./,/WalletConnect/,/Terms of use\./])assert.match(await words(),re);
    assert.match(await b.innerText(),/see less/i);await page.evaluate(()=>load());assert.match(await b.innerText(),/see less/i,'it stays open while the page refreshes');await b.tap();assert.match(await b.innerText(),/see more/i);await page.context().close();
  }
});
test('Z2. the same on every page of the small website',async()=>{
  for(const file of ['desk-link.html','launch.html','terminal.html','pumpbot.html']){
    const ctx=await browser.newContext(PHONE),page=await ctx.newPage();
    await page.route('**/*',r=>r.request().url().startsWith('http://site.test/')?r.fulfill({contentType:'text/html',body:fs.readFileSync(new URL('../'+file,import.meta.url),'utf8')}):r.abort());
    await page.goto('http://site.test/'+file+'?offline=1',{waitUntil:'domcontentloaded'});
    assert.deepEqual(await page.evaluate(small),[],file);
    const cut=await page.evaluate(()=>{const g=document.createElement('canvas').getContext('2d');return [...document.querySelectorAll('input[placeholder]')].filter(e=>e.style.width.endsWith('px')).filter(e=>{const c=getComputedStyle(e);g.font=c.fontWeight+' '+c.fontSize+' '+c.fontFamily;
      return g.measureText(e.placeholder).width+parseFloat(c.paddingLeft)+parseFloat(c.paddingRight)+2+(e.list?24:0)>parseFloat(c.width);}).map(e=>e.id);});
    assert.deepEqual(cut,[],file+': the hint in the field is not cut off');
    assert.doesNotMatch(await page.locator('meta[name=viewport]').getAttribute('content'),/user-scalable|maximum-scale/,file);
    await ctx.close();
  }
});
test('Z3. nothing is wider than the screen on a very small phone, a phone on its side, or a page zoomed to 200%',async()=>{
  for(const [name,width,height] of [['320 px',320,568],['on its side',844,390],['desktop at 200%',640,400]])for(const owner of [true,false]){
    const page=await openDesk({viewport:{width,height}},{owner});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+(owner?' owner':' visitor'));
    await page.context().close();
  }
});
test('A1. text lines up: in every card the first words start on the same line, and the numbers of a table end on the same line',async()=>{
  for(const [name,o] of [['phone',PHONE],['desktop',WIDE]]){
    const page=await openDesk(o);
    const bad=await page.evaluate(()=>{
      const out=[],seen=e=>e.getBoundingClientRect().width>0;
      const left=e=>{const r=document.createRange();r.selectNodeContents(e);return Math.round(r.getBoundingClientRect().left);};
      for(const c of document.querySelectorAll('.right>.card,#legal')){
        if(!seen(c)||c.id==='pscore')continue; // the score ring is centred on purpose
        const edge=Math.round(c.getBoundingClientRect().left+parseFloat(getComputedStyle(c).paddingLeft)+1);
        for(const e of c.querySelectorAll(':scope>.cap,:scope>.flow>.cap,:scope>p.sub,:scope>div.sub,.facts>.sub,:scope>table tr>:first-child'))
          if(seen(e)&&e.textContent.trim()&&Math.abs(left(e)-edge)>2)out.push(c.id+': "'+e.textContent.slice(0,24)+'" is '+(left(e)-edge)+'px off');
      }
      const start=e=>Math.round(e.getBoundingClientRect().left),title=left(document.querySelector('#walletgraph .cap')),inset=e=>start(e)-start(e.closest('.card,header'));
      for(const e of [document.querySelector('.logo'),document.getElementById('wgranges')])if(Math.abs(inset(e)-(title-start(document.getElementById('walletgraph'))))>2)out.push((e.id||e.className)+' is out of line');
      if(Math.abs(left(document.getElementById('health'))-start(document.querySelector('.logo')))>2)out.push('the status line is out of line');
      for(let i=1;i<5;i++){const ends=new Set([...document.querySelectorAll('#booktable tr')].map(tr=>{const r=document.createRange();r.selectNodeContents(tr.children[i]);return Math.round(r.getBoundingClientRect().right);}));
        if(Math.max(...ends)-Math.min(...ends)>1)out.push('table column '+i+' ends at '+[...ends]);}
      return out;
    });
    assert.deepEqual(bad,[],name);await page.context().close();
  }
});
test('A2. the columns of the books table share the width: no gap bigger than a third of the table',async()=>{
  const page=await openDesk(WIDE);
  const w=await page.evaluate(()=>{const t=document.getElementById('booktable').getBoundingClientRect().width;return [...document.querySelectorAll('#booktable th')].map(h=>h.getBoundingClientRect().width/t);});
  assert.ok(Math.max(...w)<=0.34,'widest column '+Math.max(...w).toFixed(2));await page.context().close();
});
// The rarer states of the desk, with the server's answer replaced by an example. The bot and real money are never on here.
const usdcView={owner:true,jupiter:true,limits:{perTrade:1,perDay:5,slippageBps:100},spent:0,open:null,log:[]};
const exampleBot={on:true,armed:true,kill:false,address:coin,funds:{usdc:12.3456,sol:0.0512},daily:-0.12,spent:3,closed:7,wins:3,losses:4,net:-0.4321,halted:false,pos:null,pending:null,gate:{ok:true,reason:'open'},log:[]};
const STATE={
  bot:{...snap(),usdc:usdcView,bot:exampleBot,botWallet:[13,12.3456],botBooks:'Books: ok'},
  message:{...snap(),usdc:usdcView,message:'Refused '+coin+' '+'x'.repeat(120)},
  real:{...snap(),usdc:usdcView,mode:'live',balanceSol:1.2345,portfolio:{net:-0.012345,closed:5,wins:2,curve:[0,-0.012],limits:{perTradeSol:0.005,maxPositions:1,dailyLossSol:0.02},daily:0,halted:false,receipts:[]}}};
const position=move=>({...snap(),position:{mint:coin,price:1e-5,qty:1e6,cost:10,time:t0-1e5,quotes:null},move,traded:coin,spark:Array.from({length:30},(_,i)=>1e-5*(1+move/100*i/29))});
async function openState(width,state,{details=true}={}){
  const ctx=await browser.newContext({viewport:{width,height:900}}),page=await ctx.newPage(),now={s:state};
  await page.route('**/status',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({...now.s,at:Date.now()})}));
  await page.goto(url+'#'+KEY,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>document.getElementById('state').textContent.startsWith('running'));
  if(state.bot){now.s={...state,bot:{...state.bot,funds:{usdc:11.9,sol:0.05}}};await page.evaluate(()=>load());await page.waitForFunction(()=>/since the last read/.test(document.getElementById('started').textContent));}
  if(details)await page.locator('#details').click();
  return page;
}
test('W1. bot mode and real mode, phone to desktop: no title breaks inside a word and nothing in the header lies on something else',async()=>{
  for(const name of ['bot','real','message'])for(const width of [320,360,390,641,768,820,821,901,1280]){
    const page=await openState(width,STATE[name],{details:false});
    const bad=await page.evaluate(()=>{
      const out=[],R=document.createRange(),words=e=>{R.selectNodeContents(e);return [...R.getClientRects()].filter(r=>r.width>0);},hit=(a,b)=>a.right>b.left+1&&b.right>a.left+1&&a.bottom>b.top+1&&b.bottom>a.top+1,$=i=>document.getElementById(i);
      for(const e of document.querySelectorAll('.cap,h1')){const walk=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);
        while(walk.nextNode()){const t=walk.currentNode;for(const m of t.textContent.matchAll(/\S+/g)){R.setStart(t,m.index);R.setEnd(t,m.index+m[0].length);if(R.getClientRects().length>1)out.push('broken word: '+m[0]);}}}
      const run=$('run').getBoundingClientRect(),left=[...words(document.querySelector('h1')),...words($('state')),$('dot').getBoundingClientRect(),$('coin').getBoundingClientRect(),...words($('coin'))],right=[...words($('cash')),...words($('started')),...words($('wl'))];
      if(left.some(r=>hit(r,run)))out.push('the run button lies on the title or the state');
      if(left.some(a=>right.some(b=>hit(a,b))))out.push('the name block lies on the balance');
      if(document.documentElement.scrollWidth>innerWidth)out.push('page wider than the screen');
      return [...new Set(out)];
    });
    assert.deepEqual(bad,[],name+' at '+width);await page.context().close();
  }
});
test('W2. large amounts in the books table never touch each other or leave the card',async()=>{
  for(const [width,p,d,n] of [[320,-1101.4,1107.5,1024],[641,-9876543.21,9876543.21,1234567],[901,-9876543.21,9876543.21,1234567]]){
    const page=await openState(width,{...snap(),usdc:usdcView,testBooks:{...books,rows:books.rows.map(b=>({...b,closed:n,wins:n/2|0,netAfterAi:p,drop:d}))}});
    const bad=await page.evaluate(()=>{const R=document.createRange(),x=e=>{R.selectNodeContents(e);return R.getBoundingClientRect();},card=document.getElementById('bookscard').getBoundingClientRect(),out=[];
      for(const tr of document.querySelectorAll('#booktable tr')){const c=[...tr.children].map(x);for(let i=1;i<c.length;i++)if(c[i].left<c[i-1].right+3)out.push('column '+i);if(c.at(-1).right>card.right-8)out.push('leaves the card');}
      return [...new Set(out)];});
    assert.deepEqual(bad,[],String(width));await page.context().close();
  }
});
test('W3. an open position: the entry and stop labels stand at their price, and the line is green above the entry and red below it',async()=>{
  for(const width of [390,820,1280])for(const move of [28.1,-4.2]){
    const page=await openState(width,{...position(move),usdc:usdcView});
    const r=await page.evaluate(()=>{const c=document.getElementById('chart'),v=c.querySelector('svg').getBoundingClientRect();return {off:[...c.querySelectorAll('span')].map(e=>Math.round(e.getBoundingClientRect().top-v.top-v.height*parseFloat(e.style.top)/100)),line:getComputedStyle(c.querySelector('polyline')).stroke,move:getComputedStyle(document.getElementById('move')).color};});
    assert.equal(r.off.length,2);assert.ok(r.off.every(n=>Math.abs(n)<=2),width+' px: labels are off by '+r.off);
    assert.equal(r.line,r.move,'the line and the number have one colour');await page.context().close();
  }
});
test('W4. with no position there is no lone dash, for the owner and for a visitor; log lines go on under their own words',async()=>{
  for(const owner of [true,false]){const page=await openDesk(PHONE,{owner});assert.equal(await page.locator('#move').isVisible(),false,owner?'owner':'visitor');
    if(owner){const starts=await page.evaluate(()=>{const R=document.createRange(),out=[];for(const row of document.querySelectorAll('#log .row:has(>.tag)')){const lines=new Map();for(const n of row.childNodes)if(!n.classList?.contains('tag')){R.selectNodeContents(n);for(const r of R.getClientRects())if(r.width>4){const k=Math.round(r.top/8);lines.set(k,Math.min(lines.get(k)??1e9,Math.round(r.left)));}}out.push([...lines.values()]);}return out;});
      assert.ok(starts.some(l=>l.length>1),'a long log line is in the example');const all=starts.flat();assert.ok(Math.max(...all)-Math.min(...all)<=6,'lines start at '+JSON.stringify(starts));}
    await page.context().close();}
});
test('C1. every word can be read: 4.5 to 1 or more against its background, in light and in dark',async()=>{
  for(const colorScheme of ['light','dark'])for(const owner of [true,false]){
    const page=await openDesk({...WIDE,colorScheme},{owner});
    const bad=await page.evaluate(()=>{
      const cv=document.createElement('canvas');cv.width=cv.height=1;const g=cv.getContext('2d',{willReadFrequently:true});
      const over=(css,on)=>{g.fillStyle='rgb('+on+')';g.fillRect(0,0,1,1);g.fillStyle=css;g.fillRect(0,0,1,1);return [...g.getImageData(0,0,1,1).data].slice(0,3);};
      const lum=c=>{const [r,b,l]=c.map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;});return .2126*r+.7152*b+.0722*l;};
      const back=e=>{const chain=[];for(let n=e;n;n=n.parentElement)chain.unshift(getComputedStyle(n).backgroundColor);return chain.reduce((on,c)=>over(c,on),[255,255,255]);};
      const out=new Set(),walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
      while(walk.nextNode()){const t=walk.currentNode,e=t.parentElement;if(!t.textContent.trim()||!e.getClientRects().length||e.closest('script,style,:disabled'))continue;
        const bg=back(e),fg=over(getComputedStyle(e).color,bg),a=lum(fg),b=lum(bg),r=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        if(r<4.5)out.add(r.toFixed(2)+' "'+t.textContent.trim().slice(0,26)+'"');}
      return [...out];
    });
    assert.deepEqual(bad,[],colorScheme+(owner?' owner':' visitor'));await page.context().close();
  }
});
test('C3. the chosen time range can be told from the others, in light and in dark',async()=>{
  for(const colorScheme of ['light','dark']){
    const page=await openDesk({...PHONE,colorScheme});
    const [a,b]=await page.evaluate(()=>['#wgranges button[aria-pressed=true]','#wgranges'].map(q=>getComputedStyle(document.querySelector(q)).backgroundColor.match(/\d+/g).slice(0,3).reduce((x,y)=>x+ +y,0)));
    assert.ok(Math.abs(a-b)>=24,colorScheme+': '+a+' against '+b);await page.context().close();
  }
});
test('C2. the page follows the light or dark setting of the phone, like Ghost Chat',async()=>{
  const seen={};
  for(const colorScheme of ['light','dark']){const page=await openDesk({...PHONE,colorScheme});seen[colorScheme]=await page.evaluate(()=>getComputedStyle(document.body).backgroundColor);await page.context().close();}
  assert.equal(seen.light,'rgb(252, 249, 242)');assert.notEqual(seen.dark,seen.light);
});
test('K1. on a phone one tap on the coin puts its whole address on the clipboard; if copying is blocked the address is shown to hold and copy',async()=>{
  const page=await openDesk({...PHONE,permissions:['clipboard-read','clipboard-write']});
  for(const button of [page.locator('#sigcoin'),page.locator('#scorecoin')]){
    await page.evaluate(()=>navigator.clipboard.writeText('nothing'));
    assert.ok((await button.boundingBox()).height>=44,'big enough for a thumb');await button.tap();
    await page.waitForFunction(async c=>await navigator.clipboard.readText()===c,coin);
  }
  assert.match(await page.locator('#sigcoin').textContent(),/^Copied/);
  await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('blocked');};document.execCommand=()=>false;});
  await page.locator('#sigcoin').tap();const note=page.locator('#psig p[role=status]');await note.waitFor();assert.ok((await note.textContent()).includes(coin));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'nothing runs off the side');
  if(process.env.SHOT)await page.locator('#psig').screenshot({path:process.env.SHOT});
  await page.context().close();
});
test('J1. the journal and "What we learned" fit on a phone and a computer: nothing cut off or on top of each other, copy buttons big enough, and Copy works',async()=>{
  for(const [name,o] of [['phone',PHONE],['small phone',{...PHONE,viewport:{width:320,height:640}}],['computer',WIDE]]){
    const page=await openDesk(o,{details:false});
    assert.equal(await page.locator('#jrows .jrow').count(),31,name);assert.match(await page.locator('#jrows .jrow').first().innerText(),/OPEN/);
    assert.match(await page.locator('#learntips').innerText(),/EARLY[\s\S]*\$11k to \$30k lost/);assert.match(await page.locator('#learnrows').innerText(),/AI refused/);
    const bad=await page.evaluate(()=>{const R=document.createRange(),box=e=>{R.selectNodeContents(e);return R.getBoundingClientRect();},out=[];
      if(document.documentElement.scrollWidth>innerWidth)out.push('page wider than the screen');
      for(const id of ['journalcard','learncard']){const card=document.getElementById(id).getBoundingClientRect();
        for(const row of document.querySelectorAll('#'+id+' .jrow,#'+id+' .lrow,#'+id+' .row')){const parts=[...row.children].map(box);
          for(const p of parts)if(p.width&&(p.left<card.left+8||p.right>card.right-8))out.push(id+' outside: '+row.innerText.slice(0,40));
          for(let i=0;i<parts.length;i++)for(let k=i+1;k<parts.length;k++){const a=parts[i],b=parts[k];if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)out.push(id+' on top: '+row.innerText.slice(0,40));}}}
      return out;});
    assert.deepEqual(bad,[],name);
    assert.equal(await page.evaluate(()=>['-$12,345.67','+$1,234.56'].map(t=>{const e=document.getElementById('jnet'),R=document.createRange();e.textContent=t;R.selectNodeContents(e);return R.getClientRects().length;}).join()),'1,1',name+': the total stays on one line');
    // The page asks again every 5 seconds: with nothing new the list is left alone, so a focused button keeps its focus.
    await page.locator('#jrows button').nth(5).focus();await page.evaluate(()=>{const f=document.getElementById('jrows').children[5];window.sameRow=()=>f.isConnected&&f.contains(document.activeElement);return load();});assert.ok(await page.evaluate(()=>sameRow()),name+': the list is not rebuilt');
    assert.equal(await page.locator('#jrows').getAttribute('role'),'region','not read out again and again');
    const b=await page.locator('#jrows button').first().boundingBox();assert.ok(b.height>=44&&b.width>=44,name);
    await page.context().close();
  }
});
test('W1. the status line ends with one dot, also where the time is written "8:06 a.m.", and the scanner names the buy rule in use',async()=>{
  let extra={};const own=await desk(0,()=>({...snap(),at:t0,...extra}),()=>{},{hosted:true,adminKey:KEY,portfolio:history,usdc});
  try{for(const [locale,time] of [['en-CA',/Last check \d+:\d\d\s[ap]\.m\.$/],['en-US',/Last check \d+:\d\d\s[AP]M\.$/]]){
    const ctx=await browser.newContext({...PHONE,locale}),page=await ctx.newPage();await page.goto(own.url+'#'+KEY,{waitUntil:'networkidle'});
    await page.waitForFunction(()=>/Last check/.test(document.getElementById('health').textContent));await page.locator('#details').click();
    assert.match(await page.locator('#health').innerText(),time,locale);
    const card=async()=>page.locator('#svc').innerText();
    extra={};await page.evaluate(()=>load());assert.match(await card(),/15\+ buys · 1\.5:1 buy\/sell/);assert.doesNotMatch(await card(),/· 2:1/);
    extra={rules:{...report(book(1),[]).rules,buyRatio:2}};await page.evaluate(()=>load());assert.match(await card(),/15\+ buys · 2:1 buy\/sell/,'real money keeps its own rule');extra={};
    await ctx.close();
  }}finally{own.server.close();}
});

test('U1. the Set-up card on a phone: every line fits, what is missing says what to tap, and the page remembers what was opened',async()=>{
  const page=await openDesk(PHONE,{details:false}),card=page.locator('#setupcard');await card.scrollIntoViewIfNeeded();
  assert.match(await page.locator('#setuppill').innerText(),/1 to do/i);const words=await card.innerText();
  for(const re of [/Works in the background/,/You can close this page/,/Everything is saved/,/JUPITER_API_KEY/,/3 of 200/])assert.match(words,re);assert.doesNotMatch(words,/BOT_WALLET_SECRET|Real money/,'the shared link does not tell how far real money is');
  const wide=await page.evaluate(()=>{const c=document.getElementById('setupcard').getBoundingClientRect();return [...document.querySelectorAll('#setupcard *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>c.right+.5||r.left<c.left-.5);}).map(e=>e.tagName+' '+e.textContent.slice(0,40));});assert.deepEqual(wide,[]);
  assert.match(await page.locator('#learndata').innerText(),/^Practice data: 1234 coins saved, 0 today, 800 followed to the end/);
  const a=card.locator('a.btn');assert.ok((await a.boundingBox()).height>=44);assert.match(await a.getAttribute('href'),/^https:\/\/developers\.jup\.ag\//);
  const lefts=await page.evaluate(()=>[...document.querySelectorAll('#setuprows .row .sub')].map(e=>Math.round(e.getBoundingClientRect().left)));assert.equal(new Set(lefts).size,1,lefts.join());
  // The letters themselves, not only their boxes: every line starts at the same place, and the words of the button stand inside it.
  const text=await page.evaluate(()=>{const out=[],walk=document.createTreeWalker(document.getElementById('setuprows'),NodeFilter.SHOW_TEXT);
    while(walk.nextNode()){const n=walk.currentNode,r=document.createRange();r.selectNodeContents(n);const b=n.parentElement.closest('a')?.getBoundingClientRect();
      if(!n.parentElement.closest('.tag'))for(const q of r.getClientRects())out.push(b?(q.left>=b.left&&q.right<=b.right?'in button':'OUT of button'):Math.round(q.left));}return [...new Set(out)];});
  assert.equal(text.length,2,text.join());assert.ok(text.includes('in button'),text.join());
  await page.locator('#details').click();await page.reload({waitUntil:'networkidle'});assert.equal(await page.evaluate(()=>document.body.classList.contains('details')),true);
  await page.context().close();
});
// A big screen is used: the cards stand in lanes, one under the other, from edge to edge, and no lane ends far above the others.
const lanes=async()=>{
  await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f))); // what a person sees: the browser puts the cards right before it paints
  const box=document.querySelector('.right'),B=box.getBoundingClientRect(),gap=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gap')),out=[];
  const cards=[...box.children].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return {id:e.id,l:r.left,r:r.right,t:r.top,b:r.bottom};});
  const starts=[...new Set(cards.map(c=>Math.round(c.l)))].sort((a,b)=>a-b),ends=[];
  for(const x of starts){const lane=cards.filter(c=>c.l<x+4&&c.r>x+4).sort((a,b)=>a.t-b.t);
    if(lane[0].t-B.top>3)out.push(lane[0].id+' starts '+Math.round(lane[0].t-B.top)+'px down');
    lane.slice(1).forEach((c,i)=>{const d=c.t-lane[i].b-gap;if(d<-1||d>3)out.push(lane[i].id+' to '+c.id+': '+Math.round(d)+'px too far');});ends.push(lane.at(-1).b);}
  if(starts.length>1&&Math.max(...cards.map(c=>c.r))<B.right-2)out.push('the right edge is empty');
  const own=[...document.querySelectorAll('#svc .svc')].filter(e=>e.getClientRects().length),row=own.map(e=>e.getBoundingClientRect()),title=e=>e.querySelector('h2').getBoundingClientRect().top-e.getBoundingClientRect().top;
  if(row.length){const y=row.at(-1).top,last=row.filter(r=>Math.abs(r.top-y)<2);if(Math.abs(last.at(-1).right-B.right)>2)out.push('the last row of the role cards is not full');if(Math.max(...row.map(r=>r.bottom))>B.top+1)out.push('the role cards stand beside the rest');
    for(const c of own)if(Math.abs(title(c)-title(own[0]))>3)out.push('the title of '+c.dataset.k+' is not on the line of the others');}
  // blank = the most empty room under the text of a card: the last card of a lane is made longer, so all lanes end alike.
  const blank=Math.max(0,...cards.map(c=>{const e=document.getElementById(c.id),k=[...e.children].filter(x=>x.getClientRects().length).map(x=>x.getBoundingClientRect().bottom);return Math.round(c.b-Math.max(c.t,...k)-24);}));
  return {out,blank,where:Object.fromEntries(cards.map(c=>[c.id,Math.round(c.l)])),lanes:starts.length,short:Math.round(Math.max(...ends)-Math.min(...ends)),use:(B.width+1)/innerWidth,over:document.documentElement.scrollWidth-innerWidth,cut:[...box.querySelectorAll('.card *,.svc *')].filter(e=>e.getClientRects().length&&!e.closest('.scroll,svg')&&e.getBoundingClientRect().right>e.closest('.card').getBoundingClientRect().right+1).map(e=>e.id||e.className||e.tagName)};
};
const SCREENS=[['iPad mini',744,1133,2],['iPad',820,1180,2],['iPad Pro',1024,1366,2],['iPad on its side',1180,820,2],['small laptop',1280,800,3],['MacBook Air',1440,790,3],['MacBook Pro',1728,1000,3],['big screen',1920,1000,4],['27 inch screen',2560,1300,5]];
test('G8. the Goal card: under the bot status, a bar and one line for each step; it fits a phone, an iPad and a laptop, and is gone after sign-out',async()=>{
  const DAY=864e5,goals=n=>goalsView({running:true,aiFrom:'server',asked:n,closes:n,net:1.5,times:Array.from({length:n},(_,i)=>t0-(n-i)*DAY/12)});let n=63;
  const d=await desk(0,()=>({...snap(),goals:goals(n)}),()=>{},{hosted:true,adminKey:KEY,portfolio:history,usdc});
  try{for(const o of [PHONE,{viewport:{width:320,height:700}},{viewport:{width:820,height:1180}},{viewport:{width:1440,height:900}}]){n=63;const page=await (await browser.newContext(o)).newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(d.url+'#'+KEY,{waitUntil:'networkidle'});await page.waitForFunction(()=>document.getElementById('goalrows').children.length>0);
    const r=await page.evaluate(()=>{const c=document.getElementById('goalcard'),B=c.getBoundingClientRect(),all=[...c.querySelectorAll('*')].filter(e=>e.getClientRects().length);
      return {after:c.previousElementSibling.id,pill:document.getElementById('goalpill').textContent,fill:parseFloat(c.querySelector('.bar s').style.width),rows:[...document.querySelectorAll('#goalrows .row')].map(e=>e.querySelector('.tag').textContent),cut:all.filter(e=>e.getBoundingClientRect().right>B.right+1||e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflow!=='visible').map(e=>e.className||e.id),over:document.documentElement.scrollWidth-innerWidth,text:c.innerText,pillHigh:document.getElementById('goalpill').getBoundingClientRect().height};});
    assert.ok(r.pillHigh<32,'the step count stays on one line: '+r.pillHigh);assert.equal(r.after,'status');assert.equal(r.pill,'4 of 6 steps');assert.equal(Math.round(r.fill),32);assert.deepEqual(r.rows,['DONE','DONE','DONE','DONE','NEXT','LATER']);assert.deepEqual(r.cut,[]);assert.ok(r.over<=0);assert.match(r.text,/63 of 200 trades finished.*about \d+ days to go/);assert.doesNotMatch(r.text,/real money can|Bot card/i,'the private link learns nothing about real money');
    // A computer without the page's own letters shows wider ones (as on GitHub's machine): still one line, and nothing cut.
    const wide=await page.addStyleTag({content:'*{font-family:"DejaVu Sans",Verdana,sans-serif!important}'}),w=await page.evaluate(()=>{const q=document.getElementById('goalpill'),t=q.previousElementSibling;return {high:q.getBoundingClientRect().height,cut:t.scrollWidth-t.clientWidth,over:document.documentElement.scrollWidth-innerWidth,gap:q.getBoundingClientRect().left-t.getBoundingClientRect().right};});
    assert.ok(w.high<32&&w.cut<=1&&w.over<=0&&w.gap>=0,'with wide letters at '+o.viewport.width+': '+JSON.stringify(w));await wide.evaluate(e=>e.remove());
    n=64;await page.evaluate(()=>load());assert.match(await page.locator('#goalsay').textContent(),/^64 of 200/);assert.deepEqual(errors,[]);
    await page.evaluate(()=>drawPrivate({...last,viewer:null}));assert.ok(await page.locator('#goalcard').isHidden());assert.doesNotMatch(await page.evaluate(()=>document.getElementById('goalcard').textContent),/64|trades finished/);await page.context().close();}}finally{d.server.close();}
});
test('G13. the day a step was reached is the day on your own clock, as in the journal',async()=>{
  const at=Date.UTC(2026,11,22,1,30),d=await desk(0,()=>({...snap(),goals:goalsView({running:true,aiFrom:'server',asked:1,closes:1,net:1,times:[at],now:at+1e6})}),()=>{},{hosted:true,adminKey:KEY,portfolio:history,usdc});
  try{for(const [timezoneId,day] of [['America/New_York','Dec 21, 2026'],['Europe/Berlin','Dec 22, 2026']]){const page=await (await browser.newContext({...PHONE,timezoneId,locale:'en-US'})).newPage();await page.goto(d.url+'#'+KEY,{waitUntil:'networkidle'});await page.waitForFunction(()=>document.getElementById('goalrows').children.length>0);
    assert.match(await page.locator('#goalrows').innerText(),new RegExp('Reached on '+day));await page.context().close();}}finally{d.server.close();}
});
test('L1. on a computer and an iPad the desk fills the screen, with the details open and closed: no empty side, no hole between cards',async()=>{
  for(const [name,width,height,want] of SCREENS)for(const details of [true,false]){
    const page=await openDesk({viewport:{width,height}},{details}),r=await page.evaluate(lanes),at=name+(details?' with details ':' ')+JSON.stringify(r);
    assert.deepEqual(r.out,[],at);assert.equal(r.lanes,want,at);assert.ok(r.use>=.92,at);assert.ok(r.over<=0,at);assert.deepEqual(r.cut,[],at);assert.ok(r.short<=3,'the lanes end at one height: '+at);await page.context().close();
  }
});
test('L4. a visitor, real mode and the USDC bot fill the screen too, and the page has no errors',async()=>{
  for(const [name,width,height,want] of SCREENS.filter((x,i)=>i%2===1)){
    const page=await openDesk({viewport:{width,height}},{owner:false,details:false}),r=await page.evaluate(lanes);assert.deepEqual(r.out,[],name+' visitor '+JSON.stringify(r));assert.ok(r.short<=3,name+JSON.stringify(r));assert.ok(r.over<=0);await page.context().close();
    for(const state of ['bot','real']){const errors=[],p=await openState(width,STATE[state]);p.on('pageerror',e=>errors.push(e.message));await p.evaluate(()=>window.addEventListener('error',e=>{window.oops=(window.oops??[]).concat(e.message);}));await p.setViewportSize({width:width-20,height});await p.waitForTimeout(200);
      const q=await p.evaluate(lanes);assert.deepEqual(q.out,[],name+' '+state+' '+JSON.stringify(q));assert.ok(q.short<=3,name+' '+state+JSON.stringify(q));assert.ok(q.over<=0);assert.deepEqual([errors,await p.evaluate(()=>window.oops??[])],[[],[]]);await p.context().close();}
  }
});
test('L2. a phone keeps one column in the old order; turning the iPad or making the window smaller puts the cards right again',async()=>{
  const order=()=>[...document.querySelectorAll('.right>section')].filter(e=>e.getClientRects().length).sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top).map(e=>e.id);
  const page=await openDesk(PHONE),phone=await page.evaluate(order);assert.deepEqual(phone.slice(0,6),['walletgraph','status','account','setupcard','smartcard','chartcard']);assert.equal((await page.evaluate(lanes)).lanes,1);await page.context().close();
  const wide=await openDesk({viewport:{width:1440,height:800}});
  for(const [width,want] of [[820,2],[1180,2],[390,1],[1440,3]]){await wide.setViewportSize({width,height:800});await wide.waitForTimeout(150);const r=await wide.evaluate(lanes);assert.deepEqual(r.out,[],width+' '+JSON.stringify(r));assert.equal(r.lanes,want);assert.ok(r.over<=0);if(want===1)assert.deepEqual(await wide.evaluate(order),phone);}
  await wide.context().close();
});
test('L3. a card that grows pushes only the cards under it, and no card changes its lane while the page is being used',async()=>{
  const page=await openDesk({viewport:{width:1440,height:800}}),where=()=>page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('.right>section')].filter(e=>e.getClientRects().length).map(e=>[e.id,Math.round(e.getBoundingClientRect().left)])));
  await page.evaluate(lanes);const before=await where();await page.evaluate(()=>{const d=document.createElement('div');d.id='grown';d.style.height='500px';document.getElementById('smartcard').append(d);});await page.waitForTimeout(100);
  let r=await page.evaluate(lanes);assert.deepEqual(r.out,[],JSON.stringify(r));assert.deepEqual(await where(),before);
  await page.evaluate(()=>document.getElementById('grown').remove());await page.waitForTimeout(100);r=await page.evaluate(lanes);assert.deepEqual(r.out,[]);assert.ok(r.short<=3);await page.evaluate(()=>load());await page.waitForTimeout(100);assert.deepEqual(await where(),before);await page.context().close();
});
test('L5. turning the iPad, zooming in or a smaller window gives the same page as opening it at that size: no long empty card, no cards over each other',async()=>{
  for(const [from,to,h=900,h2=900] of [[1366,1024],[1440,1152],[1920,1700],[2560,1440],[1024,1366],[744,1133,1133,744],[1133,744,744,1133],[1180,820,820,1180],[834,1194,1194,834]])for(const details of [true,false]){
    const fresh=await openDesk({viewport:{width:to,height:h2}},{details}),want=await fresh.evaluate(lanes);await fresh.context().close();
    const page=await openDesk({viewport:{width:from,height:h}},{details});await page.evaluate(lanes);
    await page.evaluate(()=>{window.worst=0;const look=()=>{const r=[...document.querySelectorAll('.right>section')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect());let n=0;r.forEach((a,i)=>r.slice(i+1).forEach(b=>{if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)n++;}));window.worst=Math.max(window.worst,n);requestAnimationFrame(look);};requestAnimationFrame(look);});
    await page.setViewportSize({width:to,height:h2});await page.waitForTimeout(150);const r=await page.evaluate(lanes),at=from+' to '+to+(details?' details ':' ')+JSON.stringify([r,want]);
    assert.deepEqual(r.out,[],at);assert.deepEqual(r.where,want.where,at);assert.ok(Math.abs(r.blank-want.blank)<=4,at);assert.equal(await page.evaluate(()=>window.worst),0,'cards over each other: '+at);await page.context().close();}
});
test('L6. coming back from another tab to paste a coin: the open chart and its field stay where they are; with nobody busy the lanes are given out again',async()=>{
  const back=p=>p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  for(const width of [820,1440,1920]){const page=await openDesk({viewport:{width,height:800}});await page.evaluate(()=>{const f=document.createElement('iframe');f.style.height='700px';document.getElementById('gmbox').append(f);document.getElementById('gmbox').hidden=false;document.getElementById('gmmint').focus();});
    const was=(await page.evaluate(lanes)).where;await back(page);assert.deepEqual((await page.evaluate(lanes)).where,was,String(width));
    await page.evaluate(()=>{document.getElementById('gmbox').textContent='';});await back(page);assert.deepEqual((await page.evaluate(lanes)).where,was,width+' typing');await page.context().close();}
});
test('L7. a desk that stays open while trades come in does not get long empty cards; nothing moves while somebody uses the page',async()=>{
  const page=await openDesk({viewport:{width:1440,height:800}});await page.evaluate(lanes);const was=await page.evaluate(()=>{const c=laneOf.filter(l=>l[1]===0&&!longer.get(l[0])).at(-1)[0],d=document.createElement('div');d.style.height='1500px';d.id='grown';c.append(d);return c.id;});
  const r=await page.evaluate(lanes);assert.ok(r.blank>300,was+JSON.stringify(r));
  await page.mouse.move(300,300);await page.evaluate(()=>even());assert.deepEqual((await page.evaluate(lanes)).where,r.where,'the mouse moved a moment ago');
  await page.evaluate(()=>{touched=0;document.getElementById('gmmint').focus();even();});assert.deepEqual((await page.evaluate(lanes)).where,r.where,'typing');
  await page.evaluate(()=>{document.activeElement.blur();document.querySelector('#wgranges button').focus();touched=0;even();});const s=await page.evaluate(lanes); // a button that was clicked once keeps the focus: that is no typing
  assert.deepEqual(s.out,[]);assert.ok(s.blank<r.blank-200,JSON.stringify([r.blank,s.blank]));
  await page.evaluate(()=>{document.getElementById('grown').remove();touched=0;});await page.evaluate(lanes);await page.evaluate(()=>even());assert.deepEqual((await page.evaluate(lanes)).where,s.where,'not again within five minutes');await page.context().close();
});
test('L10. zoomed in or out the space between the cards stays the same, also under a long card',async()=>{
  for(const zoom of [.67,.9,1.1,1.25]){const b=await chromium.launch({args:['--force-device-scale-factor='+zoom]});
    try{const page=await (await b.newContext({viewport:null})).newPage();await page.goto(url+'#'+KEY,{waitUntil:'networkidle'});await page.waitForFunction(()=>document.getElementById('state').textContent.startsWith('running'));
      const r=await page.evaluate(async()=>{const d=document.createElement('div');d.style.height='1700px';document.getElementById('smartcard').append(d);await new Promise(f=>setTimeout(f,300));
        const c=[...document.querySelectorAll('.right>section')].filter(e=>e.getClientRects().length).map(e=>[e.id,e.getBoundingClientRect()]);let least=1e9,who='';for(const [i,a] of c)for(const [j,b] of c){const g=b.top-a.bottom;if(i!==j&&g>-2&&g<60&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&g<least){least=g;who=i+' > '+j;}}
        return {least,who,dpr:devicePixelRatio,lanes:document.body.classList.contains('lanes')&&innerWidth,gap:parseFloat(getComputedStyle(document.querySelector('.right')).columnGap)};});
      assert.ok(Math.abs(r.dpr-zoom)<.01&&r.lanes>=700,JSON.stringify(r));assert.ok(r.least>=r.gap-1.5&&r.least<=r.gap+4,zoom+' '+JSON.stringify(r));}finally{await b.close();}}
});
test('L8. printed or saved as a PDF from a wide screen the cards stand under each other, each as wide as the paper',async()=>{
  for(const width of [820,1366,1440]){const page=await openDesk({viewport:{width,height:900}});await page.evaluate(lanes);await page.emulateMedia({media:'print'});await page.setViewportSize({width:760,height:1000});
    const r=await page.evaluate(()=>{const B=document.querySelector('.right').getBoundingClientRect(),c=[...document.querySelectorAll('.right>section')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect()).sort((a,b)=>a.top-b.top);return {narrow:c.filter(x=>x.width<B.width-1).length,over:c.filter((x,i)=>i&&x.top<c[i-1].bottom-1).length,n:c.length};});
    assert.ok(r.n>8);assert.deepEqual([r.narrow,r.over],[0,0],width+JSON.stringify(r));await page.context().close();}
});
test('L9. the page gives out its lanes without one notice of the browser about sizes that go round in circles, and before the big wallet scripts are there',async()=>{
  for(const width of [820,1280,1300,1333,1440,1511,1920,2560]){const page=await (await browser.newContext({viewport:{width,height:800}})).newPage();await page.addInitScript(()=>{window.oops=[];window.addEventListener('error',e=>window.oops.push(e.message));});
    await page.goto(url+'#'+KEY,{waitUntil:'networkidle'});await page.waitForFunction(()=>document.getElementById('state').textContent.startsWith('running'));await page.locator('#details').click();await page.waitForTimeout(100);await page.setViewportSize({width:width-20,height:800});await page.waitForTimeout(150);
    assert.deepEqual(await page.evaluate(()=>window.oops),[],String(width));await page.context().close();}
  const page=await (await browser.newContext({viewport:{width:1440,height:800}})).newPage();let free;const gate=new Promise(f=>{free=f;});await page.route('**/vendor/*',async r=>{await gate;await r.continue();});await page.goto(url+'#'+KEY,{waitUntil:'commit'});
  await page.waitForFunction(()=>document.body?.classList.contains('lanes'),null,{timeout:4000});free();await page.context().close();
});

// The AI team card: both models with their job, the newest trades, nothing cut off or wider than the screen; a stranger never gets it.
test('T1. the AI team card is readable on a phone and a computer, and private',async()=>{
  const st={plan:{v:2,list:['Avoid coins with fewer than 12 different buyers in 30 seconds','Say SELL when sells pass buys after a gain of 10 percent'],why:'x',upTo:0,seen:20,day:'d',today:2},day:'d',buy:{n:4,usd:.031},look:{n:61,usd:.0012},advise:{n:4,usd:.0001},review:{n:2,usd:.0001},rows:[{mint:coin,at:1,plan:2,done:{pct:14.2,move:18},looks:9,last:{act:'HOLD',why:'x'},lesson:'Broad buying carried it to the target within two minutes.'},{mint:coin,at:2,done:{pct:-11.4,move:-9},last:{act:'SELL',why:'W'.repeat(100)},sell:{move:3.1},lesson:'It fell when the biggest buyer sold.'},{mint:coin,at:3,last:{act:'HOLD',why:'Buyers still outnumber sellers'}}]};
  const team=teamView(st,{ai:{day:'d',limit:5}});extra={team,wide:{since:1.79e12,say:'Ghost Dip: 3 of 200 finished trades with these rules.',now:{closed:3,wins:1,avg:-1,net:-.1},next:null,rules:{size:'x',now:'x'},rows:[]},small:false,brain:{picks:[],models:brainView({paper:{log:[]},agent:{picks:[]}}).models}}; // the models are a part of the one card
  try{for(const o of [PHONE,WIDE]){const page=await openDesk(o),card=page.locator('#teamcard');await card.waitFor({state:'visible'});const text=await card.innerText();
    for(const x of ['Trader','Advisor','Reviewer','Decides: buy or skip','Second opinion','Too early to judge','Plan 2, written','Since then: 1 trade, 1 won','Avoid coins with','4 buy decisions','61 looks','Buyers still outnumber sellers','It fell when the biggest buyer sold','said SELL at +3.1%'])assert.ok(text.toLowerCase().includes(x.toLowerCase()),x);
    assert.deepEqual(await card.evaluate(c=>[...c.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>c.getBoundingClientRect().right+1).map(e=>e.className)),[]);
    assert.equal(new Set(await card.evaluate(c=>[...c.querySelectorAll('.row')].flatMap(r=>[...r.querySelectorAll('b,.sub')].map(e=>{const g=document.createRange();g.selectNodeContents(e);return Math.round(g.getClientRects()[0].left);})))).size,1,'every line starts at the same place');
    if(process.env.SHOT)await card.screenshot({path:process.env.SHOT+(o===PHONE?'-phone':'-wide')+'.png'});await page.context().close();}
    const page=await openDesk(PHONE,{owner:false,details:false});assert.equal(await page.locator('#teamcard').isVisible(),false);assert.equal(await page.locator('#teamcard').evaluate(c=>/grok|deepseek|kimi|glm|gemini/i.test(c.textContent)),false);await page.context().close();
  }finally{extra={};}
});

test('T2. the Ghost Dip card is readable on a phone, an iPad and a computer, and private',async()=>{
  const r=(closed,wins,avg,net,over={})=>({closed,wins,avg,net,drop:2,open:0,paused:false,...over});
  extra={small:false,wide:{since:1.79e12,goal:200,say:'Ghost Dip: 128 of 200 finished trades with these rules. Too early to say if they work.',now:r(128,41,-2.4,-15.61,{paused:true}),next:null,
    rules:{size:'$11k to $500k',now:'$11k to $500k · up 15% or more in 2 minutes · sell at +8% or -8% or after 5 minutes · 20 different traders · any liquidity'},rows:[{mint:coin,out:1.79e12,pct:28.4,net:1.42,why:'profit'},{mint:coin,out:1.79e12,pct:-17.8,net:-.89,why:'stop'}]},
    market:{up:true,watched:41,ready:2,wallets:3,no:[['not enough more buyers than sellers',33],['few wallets own most of it',6]]},brain:{picks:[{mint:coin,at:1.79e12,buy:true,bought:true,say:'The Trader said buy',votes:[{who:'Trader',yes:true,why:'Many different traders'},{who:'Advisor',yes:false,why:'73% sure'}]},{mint:coin,at:1.79e12,buy:false,bought:false,say:'The Trader said no',votes:[{who:'Trader',yes:false,why:'x'},{who:'Advisor',yes:null,why:'did not answer'}]},{mint:coin,at:1.79e12,buy:null,bought:false,say:'deciding now',votes:[]}],
      models:['trader','advisor'].map((job,k)=>({name:['Trader','Advisor'][k],job,yes:{n:31,avg:2.1},no:{n:9,avg:-6.4},say:'Too early to judge: it needs 20 of each'}))},team:teamView({},{ai:{day:'d',limit:10}})};
  try{for(const o of [PHONE,{...PHONE,viewport:{width:360,height:780}},{viewport:{width:820,height:1180}},WIDE]){const page=await openDesk(o),card=page.locator('#widecard');await card.waitFor({state:'visible'});const text=await card.innerText();
    for(const x of ['Ghost Dip','128','2.4%','15.61','20 different traders','paused until tomorrow','BOUGHT','SKIPPED','The Trader said buy','deciding now','Trader: yes (Many different traders)','Advisor: no (73% sure)','Advisor: no answer','New buys are switched off','SMALL_BUYS','41 in the $11k','buyers than sellers 33×','3 wallets you follow','Decides: buy or skip, then hold or sell','After its yes +2.1% a trade (31)','after its no -6.4% (9)','Writes the lesson after each trade','These rules are a test and may lose'])assert.ok(text.includes(x),x);
    assert.deepEqual(await card.evaluate(c=>[...c.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>c.getBoundingClientRect().right+1).map(e=>e.tagName)),[]);
    assert.equal(new Set(await card.evaluate(c=>[...c.querySelectorAll('.row')].flatMap(r=>[...r.querySelectorAll('b,.sub')].map(e=>{const g=document.createRange();g.selectNodeContents(e);return Math.round(g.getClientRects()[0].left);})))).size,1,'every line starts at the same place');
    if(process.env.SHOT)await card.screenshot({path:process.env.SHOT+'-w'+o.viewport.width+'.png'});await page.context().close();}
    const page=await openDesk(PHONE,{owner:false,details:false});assert.equal(await page.locator('#widecard').isVisible(),false);await page.context().close();
  }finally{extra={};}
});
test('F1. the practice cards on a very small phone, a phone and a computer: the total stays on one line, the bets stand apart from the text, nothing is cut off',async()=>{
  const open=[{coin:'1000000MOGWAI',mint:coin,at:t0,since:t0,src:'pool',half:true,value:9,fees:1,price:1,cost:1,net:-1234.56,pct:-20.4,perDay:.01}],done=[{...open[0],in:t0-1,out:t0,why:'TP1 was taken, then it was back at the price it began with'}];
  const bets={since:1,stake:61,running:true,coins:947,can:3,n:31,wins:20,net:-10234.56,avg:1,avgWo3:.5,other:.1,need:30,verdict:'passing',tp1:3,tp2:2,open,done};
  extra={crash:{since:1,account:1,stake:61,running:true,n:131,wins:60,net:-10234.56,avg:-1.2,avgWo3:-2,need:100,missed:12,skipped:3,late:7,verdict:'failing',open:[{coin:'1000000MOGWAI',at:t0,late:3,net:-1234.56,pct:-20.4}],done:[{coin:'1000000MOGWAI',at:t0-1,out:t0,why:'the price rose 5.7%',late:3,net:-1234.56,pct:-20.4}]},callouts:{why:'GMGN did not answer: it tries again',running:true,calls:9876,coins:1234,need:100,days:7,stake:61,rows:[['first','First call'],['none','No callout (to compare)']].map(([id,name])=>({id,name,closed:131,wins:60,avg:-12.3,avgWo3:-13,net:-10234.56,open:[coin],verdict:id==='none'?null:'failing'})),done:[{who:'Good callers',mint:coin,out:t0,net:-1234.56,pct:-20.4,why:'no price for 30 minutes: written off'}]},falls:bets,falls2:bets,newcoins:{...bets,day:t0,next:[{coin:'XIAOMI',at:t0}]},pools:{start:244,value:251.5,net:-10234.56,fees:4,price:5,costs:1.5,since:1,closed:1,tp1:1,tp2:1,running:true,open,done}};
  for(const o of [{viewport:{width:320,height:568}},PHONE,WIDE]){
    const page=await openDesk(o),bad=await page.evaluate(()=>['pool','fall','fall2','new','call','crash'].flatMap(c=>{
      const $=x=>document.getElementById(c+x),box=e=>e.getBoundingClientRect(),r=document.createRange(),out=[];r.selectNodeContents($('net'));
      if($('card').hidden)out.push(c+': not there');if(r.getClientRects().length!==1)out.push(c+': the total breaks');
      const gap=box($('rows').firstElementChild).top-box($('say')).bottom;if(gap<8)out.push(c+': '+gap+' px between text and bets');
      for(const e of $('card').querySelectorAll('*'))if(box(e).right>box($('card')).right+.5)out.push(c+': '+e.className+' is cut off');return out;}));
    assert.deepEqual(bad,[],o.viewport.width+' px');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.context().close();
  }
  extra={};
});
