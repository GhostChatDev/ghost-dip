// The help texts and the website must name the service that runs. On 1 January 2027 the owner tried a new one, ghost-dip, and deleted it the same day: the Desk is
// ghost-dip-desk. Nothing may point to the deleted address: anybody can take it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),name=/type: web\s+name: (\S+)/.exec(src('render.yaml'))[1];
test('SV1. every help text names the service that render.yaml makes',()=>{
  assert.equal(name,'ghost-dip-desk');
  for(const f of ['setup.mjs','deskpage.mjs','RENDER.md']){const l=[...src(f).matchAll(/Render\W{1,4}(?:open )?\W{0,2}(ghost-dip[a-z-]*)/g)].map(m=>m[1]);assert.ok(l.length,f);for(const x of l)assert.equal(x,name,f);}
  for(const f of ['setup.mjs','deskpage.mjs','RENDER.md','render.yaml','desk-link.html','HANDOFF.md'])assert.doesNotMatch(src(f),/https:\/\/ghost-dip\.onrender\.com/,f);
});
