import test from 'node:test';
import assert from 'node:assert/strict';
import {deskPage} from '../deskpage.mjs';
import {report} from '../desk.mjs';
import {book} from '../strategy.mjs';

// A stand-in page: every element keeps what draw() sets on it, so the test can read the result.
const make=()=>{
  const els=new Map();
  const node=()=>new Proxy({style:{setProperty(){}},dataset:{},children:[],className:''},{get(t,k){if(k in t)return t[k];
    if(['append','appendChild','replaceChildren','setAttribute','addEventListener','setProperty'].includes(k))return(...a)=>{t.children=a;};
    return undefined;},set(t,k,v){t[k]=v;return true;}});
  const body=node();body.classList={toggle(){}};
  const document={body,getElementById:id=>{if(!els.has(id))els.set(id,node());return els.get(id);},createElement:()=>node(),createElementNS:()=>node(),createTextNode:()=>node()};
  const code=deskPage.slice(deskPage.indexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  const {draw}=new Function('document','fetch','location','setInterval',code+';return {draw};')(document,async()=>({ok:false}),{hash:''},()=>0);
  return {draw,body,el:id=>document.getElementById(id)};
};
// A full snapshot from the desk's own report(), so the page gets every field it expects; only the numbers under test change.
const snap=(extra={})=>({...report(book(55),[]),running:true,message:'Scanning',at:Date.now(),ai:0,...extra});

test('1. the page marks running and stopped, so the scan motion only plays while the bot runs',()=>{
  const p=make();
  p.draw(snap({running:true}));
  assert.equal(p.body.dataset.run,'on');
  p.draw(snap({running:false}));
  assert.equal(p.body.dataset.run,'off');
});

test('2. a closed winning trade flashes win, a closed losing trade flashes loss',()=>{
  const p=make();
  p.draw(snap());
  assert.equal(p.body.dataset.pl,undefined,'no flash on the first draw');
  p.draw(snap({closed:1,wins:1,cash:57}));
  assert.equal(p.body.dataset.pl,'win');
  assert.match(p.el('wl').className,/pop\d win/);
  p.draw(snap({closed:2,wins:1,losses:1,cash:56}));
  assert.equal(p.body.dataset.pl,'loss');
  assert.match(p.el('cash').className,/pop\d loss/);
});

test('3. the same numbers drawn again do not flash, and the first draw after a reload never replays old trades',()=>{
  const p=make();
  p.draw(snap({closed:5,wins:3,losses:2}));
  assert.equal(p.body.dataset.pl,undefined);
  p.draw(snap({closed:5,wins:3,losses:2}));
  assert.equal(p.body.dataset.pl,undefined);
});

test('3b. switching between paper and real is not a new closed trade, so nothing flashes',()=>{
  const p=make();
  p.draw(snap({closed:3,wins:2,losses:1}));
  p.draw(snap({mode:'live',closed:5,wins:4,losses:1,portfolio:null}));
  assert.equal(p.body.dataset.pl,undefined,'a different book must not flash');
  p.draw(snap({mode:'live',closed:6,wins:5,losses:1,portfolio:null}));
  assert.equal(p.body.dataset.pl,'win','a new trade in the same book still flashes');
});

test('4. two wins in a row take turns between two animation names, so the second flash plays too',()=>{
  const p=make();
  p.draw(snap());
  p.draw(snap({closed:1,wins:1}));
  const a=p.el('wl').className.split(' ')[0];
  p.draw(snap({closed:2,wins:2}));
  const b=p.el('wl').className.split(' ')[0];
  assert.notEqual(a,b);
});

test('5. the motion CSS moves only transform and opacity, and stops for reduced motion',()=>{
  const css=deskPage.slice(deskPage.indexOf('/* Motion.'),deskPage.indexOf('</style>'));
  assert.match(css,/prefers-reduced-motion:reduce/);
  const frames=[...css.matchAll(/@keyframes (\w+)\{(.*?)\}\n/g)].map(m=>m[0]);
  assert.ok(frames.length>=7,'the keyframes are there');
  for(const f of frames)assert.doesNotMatch(f,/\b(width|height|top|left|blur|box-shadow|filter)\s*:/,'a heavy property moves in '+f.slice(0,24));
  assert.doesNotMatch(css,/backdrop-filter|filter:blur/,'no blur in the motion');
  assert.equal((css.match(/infinite/g)||[]).length<=4,true,'at most four things loop at once');
});

test('6. the logo is in the header and nothing in the motion is loaded from outside',()=>{
  assert.match(deskPage,/<img class="logo" src="\/logo" alt="Ghost Dip logo"/);
  const css=deskPage.slice(deskPage.indexOf('/* Motion.'),deskPage.indexOf('</style>'));
  assert.doesNotMatch(css,/url\(|@import/);
});
