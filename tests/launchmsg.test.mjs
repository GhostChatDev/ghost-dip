// The launch terminal (and the same page as index.html): an error of the "Add any position" form stands under that form.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
for(const f of ['launch.html','index.html'])test(f+': the form\'s own errors go to its own message line',()=>{
  const s=readFileSync(new URL('../'+f,import.meta.url),'utf8'),line=s.split('\n').find(l=>l.startsWith('const guard ='));
  const said=[],guard=new Function('setMsg','render',line+';return guard;')((id,t,bad)=>said.push([id,t,bad]),()=>{});
  guard(()=>{throw Error('no cap');},'mMsg')({});guard(()=>{throw Error('x');})({});assert.deepEqual(said,[['mMsg','no cap',true],['tMsg','x',true]]);
  const form=s.slice(s.indexOf("$('manualForm').addEventListener"));assert.match(form.slice(0,form.indexOf('</script>')<0?1500:1500),/\}, 'mMsg'\)\(/);
});
