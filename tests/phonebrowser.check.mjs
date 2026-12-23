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
