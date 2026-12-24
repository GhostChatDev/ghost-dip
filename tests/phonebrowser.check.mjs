// Step 1, real browser: at 412 px wide with the paper details open, the desk is ONE column and nothing
// runs past the right edge. Needs Playwright (installed by the web check); without it the test fails, it never passes silently.
import test from 'node:test';
import assert from 'node:assert/strict';
import {desk} from '../desk.mjs';

// The browser test lives outside the `tests/*.test.mjs` pattern (the paper worker job has no browser); the
// web check runs it by name. See web.yml "Run the phone desk check".
const status={picks:{total:0,inRange:0},roles:[],journal:[],closed:0,rules:{stopLossPct:8,takeProfitPct:20},usdc:{log:[],spent:0}};
test('412 px, details open: one column, nothing past the right edge',async t=>{
  let chromium;
  try{({chromium}=await import('playwright'));}
  catch{try{({chromium}=await import('/opt/ghost-check/node_modules/playwright/index.mjs'));}
    catch{assert.fail('Playwright is missing: the phone check needs it');}}
  const {server,url}=await desk(0,()=>({...status,picks:{total:0,inRange:0,why:'none'}}),()=>{});
  t.after(()=>server.close());
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:412,height:900}});
  await page.goto(new URL('/',url).href,{waitUntil:'load'});
  await page.locator('#details').click();
  await page.waitForTimeout(300);
  const r=await page.evaluate(()=>{
    const main=document.querySelector('main');
    const cols=main?getComputedStyle(main).gridTemplateColumns.split(' ').length:0;
    const over=document.documentElement.scrollWidth-window.innerWidth;
    const wide=[...document.querySelectorAll('main section,.right section,#papersafety')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.right>window.innerWidth+1;}).length;
    return {cols,over,wide};
  });
  assert.equal(r.cols,1,'main is one column');
  assert.equal(r.over<=2,true,'the page is not wider than the phone screen (over by '+r.over+'px)');
  assert.equal(r.wide,0,'no card runs past the right edge');
});

// The hosted Desk is private: a visitor sees the message and the card titles, one column, and no console error.
test('412 px, hosted, a visitor: the private message shows, the cards keep their titles, nothing past the right edge',async t=>{
  let chromium;
  try{({chromium}=await import('playwright'));}
  catch{try{({chromium}=await import('/opt/ghost-check/node_modules/playwright/index.mjs'));}
    catch{assert.fail('Playwright is missing: the phone check needs it');}}
  const {server,url}=await desk(0,()=>({...status,cash:77.77}),()=>{},{hosted:true,adminKey:'test-admin-key-0123456789abcdef',portfolio:()=>({points:[]})});
  t.after(()=>server.close());
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:412,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error'&&!/favicon/.test(m.location().url))errors.push(m.text());});
  await page.goto(url,{waitUntil:'networkidle'});
  await page.getByText('Private desk: open your private link').first().waitFor({timeout:5000});
  await page.locator('#details').click();
  for(const title of ['ANALYST','SCANNER','RISK','EXECUTION','LEDGER'])await page.getByRole('heading',{name:title,exact:true}).waitFor({timeout:2000});
  const r=await page.evaluate(()=>({text:document.body.innerText,over:document.documentElement.scrollWidth-window.innerWidth,
    cols:getComputedStyle(document.querySelector('main')).gridTemplateColumns.split(' ').length}));
  assert.ok(!r.text.includes('77.77'),'no balance on the visitor page');
  await page.setViewportSize({width:1280,height:800});
  const out=await page.evaluate(()=>[...document.querySelectorAll('#svc .card')].filter(c=>[...c.children].some(e=>e.getBoundingClientRect().right>c.getBoundingClientRect().right)).map(c=>c.querySelector('h2').textContent));
  assert.deepEqual(out,[],'desktop: nothing sticks out of a service card');
  assert.equal(r.cols,1,'main is one column');
  assert.ok(r.over<=2,'the page is not wider than the phone screen (over by '+r.over+'px)');
  assert.deepEqual(errors,[]);
});

// Tidy layout, on a phone, a tablet and a desktop, with real-shaped data: nothing sticks out of its card, cards share the same
// edges, every button is tall enough for a thumb, the value line fills its card, and the logo is the picture alone (no words).
const {report}=await import('../desk.mjs');
const {book}=await import('../strategy.mjs');
const coin='C'.repeat(44),t0=Date.now();
// Wide numbers, so the books table is measured at its worst.
const books={since:t0-864e5,aiCost:0.0312,rows:['+20/-8','+30/-10','+40/-12','+80/-20'].map((name,i)=>({name,main:!i,closed:1284,wins:512,net:-1234.5,netAfterAi:-1234.56,drop:1310.77}))};
const full=()=>({testBooks:books,...report({...book(58.1),log:[{side:'buy',mint:coin,price:1e-5,qty:1e6,fee:0.12,time:t0-9e5,reason:'rising'},{side:'sell',mint:coin,price:1.2e-5,qty:1e6,fee:0.12,time:t0-6e5,reason:'take profit'}]},
  [{mint:coin,cap:11200,buys:31,sells:9,change:18,volume:2300,price:1.1e-5,priceAt:t0,at:t0}],null,null,[],[],null,[{mint:coin,role:'decision',said:'WAIT',pass:false,reason:'few buyers in the last minute',cost:0.003,at:t0-6e4}],null,true,{spent:0.05,limit:0.5,why:'',on:true}),
  running:true,busy:false,message:'Scanning',at:t0,ai:0.05,paperSafetyActive:true,safety:null,bot:null});
const history=()=>({points:Array.from({length:60},(_,i)=>({t:t0-(60-i)*6e4,total:55+Math.sin(i/6)})),start:55,now:56,change:1,changePct:1.8,high:56,low:54,maxDrawdownPct:3.4});
test('tidy layout at phone, tablet and desktop size, and a logo without words',async t=>{
  let chromium;
  try{({chromium}=await import('playwright'));}
  catch{try{({chromium}=await import('/opt/ghost-check/node_modules/playwright/index.mjs'));}
    catch{assert.fail('Playwright is missing: the layout check needs it');}}
  const key='test-admin-key-0123456789abcdef';
  const {server,url}=await desk(0,full,()=>{},{hosted:true,adminKey:key,portfolio:history,
    usdc:{owner:null,wc:null,view:()=>({owner:false,jupiter:false,limits:{perTrade:1,perDay:5,slippageBps:100},spent:0,open:null,log:[]})}});
  t.after(()=>server.close());
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  // "wide letters": a phone with a wider font or larger text, so the result does not depend on the fonts of one computer.
  for(const [name,width,height,wide] of [['small phone',360,740],['small phone, wide letters',360,740,true],['phone',390,844],['tablet, wide letters',820,1100,true],['tablet',820,1100],['desktop',1280,800],['desktop, wide letters',1280,800,true]])for(const hash of ['','#'+key]){
    const page=await browser.newPage({viewport:{width,height}}),who=name+(hash?' (owner)':' (visitor)');
    await page.goto(url+hash,{waitUntil:'networkidle'});
    if(wide)await page.addStyleTag({content:'*{letter-spacing:.06em!important}'});
    await page.waitForFunction(h=>document.getElementById('state').textContent.startsWith(h?'running':'private'),hash);
    assert.equal(await page.locator('#booktable').isVisible(),!!hash,who+': the books table is for the owner only');
    for(const open of [false,true]){
      if(open)await page.locator('#details').click();
      const bad=await page.evaluate(()=>{
        const out=[],box=e=>e.getBoundingClientRect(),seen=e=>box(e).width>0&&box(e).height>0;
        for(const c of document.querySelectorAll('.card,header'))if(seen(c))for(const e of c.querySelectorAll('*'))
          if(seen(e)&&!e.closest('svg,.scroll')&&(box(e).right>box(c).right+1||box(e).left<box(c).left-1))out.push('sticks out: '+(e.id||e.className||e.tagName)+' of '+(c.id||c.dataset.k||'header'));
        const wide=[...document.querySelectorAll('.right>.wide,header,#health,#legal')].filter(seen);
        // One column (phone): every full-width card ends at one line. Lanes (tablet, computer): every card starts and ends exactly on a lane, and the last lane ends at that line too.
        const grid=document.querySelector('.right'),B=box(grid),lanes=+getComputedStyle(grid).getPropertyValue('--lanes')||1,gap=parseFloat(getComputedStyle(grid).columnGap),w=(B.width-gap*(lanes-1))/lanes;
        if((lanes>1)!==(innerWidth>=700))out.push('lanes: '+lanes);
        const full=lanes>1?wide.filter(e=>!grid.contains(e)):wide,right=new Set(full.map(e=>Math.round(box(e).right)));if(right.size>1)out.push('right edges differ: '+[...right]);
        if(lanes>1){const on=x=>Math.abs(x-Math.round(x))*(w+gap)<=1.5,cards=[...grid.children].filter(seen);if(Math.abs(B.right-[...right][0])>1)out.push('the lanes end at '+B.right+', the header at '+[...right]);
          for(const c of cards)if(!on((box(c).left-B.left)/(w+gap))||!on((box(c).right-B.left+gap)/(w+gap)))out.push('not on a lane: '+c.id+' '+box(c).left+' to '+box(c).right);
          if(!cards.some(c=>Math.abs(box(c).right-B.right)<=1))out.push('the last lane is empty');}
        for(const b of document.querySelectorAll('button,.in'))if(seen(b)&&box(b).height<44)out.push('too small to tap: '+(b.id||b.textContent)+' '+box(b).height);
        const line=document.getElementById('wgline'),svg=document.getElementById('wgchart');
        if(line.getAttribute('points')&&box(line).width<0.95*box(svg).width)out.push('the value line fills only '+Math.round(100*box(line).width/box(svg).width)+'% of its card');
        if(document.documentElement.scrollWidth>innerWidth)out.push('page wider than the screen');
        return [...new Set(out)];
      });
      assert.deepEqual(bad,[],who+(open?', details open':''));
    }
    const white=await page.evaluate(()=>{const i=document.querySelector('.logo'),c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const x=c.getContext('2d');x.drawImage(i,0,0);
      const d=x.getImageData(0,0,c.width,c.height).data;let n=0;for(let k=0;k<d.length;k+=4)if(d[k]>200&&d[k+1]>200&&d[k+2]>200)n++;return n;});
    assert.equal(white,0,'the logo has no white words in it');
    await page.close();
  }
});
