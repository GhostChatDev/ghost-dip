// The help texts must name the service as Render shows it. New name since 1 January 2027: the owner set the Desk up again, on a new address.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),name=/type: web\s+name: (\S+)/.exec(src('render.yaml'))[1];
test('SV1. every help text names the service that render.yaml makes',()=>{
  assert.equal(name,'ghost-dip');
  for(const f of ['setup.mjs','deskpage.mjs','RENDER.md']){const l=[...src(f).matchAll(/Render\W{1,4}(?:open )?\W{0,2}(ghost-dip[a-z-]*)/g)].map(m=>m[1]);assert.ok(l.length,f);for(const x of l)assert.equal(x,name,f);assert.doesNotMatch(src(f),/ghost-dip-desk/,f);}
});
