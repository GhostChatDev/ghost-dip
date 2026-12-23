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
