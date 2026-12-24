// "Use my AI key" says why a key was not taken, in words, and never shows the key.
import test from 'node:test';
import assert from 'node:assert/strict';
import {deskPage} from '../deskpage.mjs';
const page=answer=>{
  const els=new Map(),sent=[],node=()=>({style:{setProperty(){}},dataset:{},children:[],className:'',hidden:false,textContent:'',value:'',classList:{toggle(){}},append(){},appendChild(){},replaceChildren(){},setAttribute(){},animate(){}});
  const document={body:node(),getElementById:id=>{if(!els.has(id))els.set(id,node());return els.get(id);},createElement:node,createElementNS:node,createTextNode:node};
  new Function('document','fetch','location','setInterval',deskPage.slice(deskPage.lastIndexOf('<script>')+8,deskPage.lastIndexOf('</script>')))(document,async(u,o)=>{if(u!=='/aikey')return {ok:false,status:500};sent.push(JSON.parse(o.body).key);return answer();},{hash:''},()=>0);
  const el=id=>document.getElementById(id);
  return {el,sent,press:async v=>{el('aikey').value=v;await el('aisave').onclick();return el('who').textContent;}};
};
const no=status=>async()=>({ok:false,status,json:async()=>({})}),GOOD='sk-or-made-up-key-for-tests-0123456789';
test('W1. an empty box is called empty and nothing is sent',async()=>{const p=page(no(400));for(const v of ['','  '])assert.match(await p.press(v),/box is empty.*nothing was changed/i);assert.deepEqual(p.sent,[]);});
test('W2. a wrong key: how long it is, a space inside, and how a right one starts; never the key itself',async()=>{
  const p=page(no(400));let s=await p.press('abc12');assert.match(s,/5 characters.*sk-or-/);assert.ok(!s.includes('abc12'));
  s=await p.press('zebra apple violin 123456789');assert.match(s,/space/);assert.ok(!s.includes('zebra'));assert.equal(p.el('aikey').value,'');
});
test('W3. an ended sign-in and a silent server are not blamed on the key',async()=>{
  assert.match(await page(no(403)).press(GOOD),/sign in.*again/i);
  for(const a of [no(500),async()=>{throw Error('down');}]){const s=await page(a).press(GOOD);assert.match(s,/no answer from the server/i);assert.doesNotMatch(s,/refused|made-up/);}
});
test('W4. a good key is taken, without the spaces around it',async()=>{const p=page(async()=>({ok:true,status:200}));assert.match(await p.press(' '+GOOD+'\n'),/accepted/);assert.deepEqual(p.sent,[GOOD]);});
