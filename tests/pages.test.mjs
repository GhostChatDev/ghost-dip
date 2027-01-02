// What the github.io site really gets. This runs the shell step "Collect site files" of .github/workflows/pages.yml in a
// temporary folder, on copies of the real files, and looks at the site it makes. Nothing in the repository is changed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {cpSync,existsSync,mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT=fileURLToPath(new URL('..',import.meta.url));
const repo=name=>readFileSync(join(ROOT,name),'utf8');

// The lines under "run: |" of that one step, without their indent.
function collectStep(){
  const lines=repo('.github/workflows/pages.yml').split('\n');
  const run=lines.findIndex((l,i)=>i>lines.findIndex(x=>x.includes('- name: Collect site files'))&&/^\s*run: \|\s*$/.test(l));
  assert.ok(run>0,'pages.yml has a "Collect site files" step');
  const indent=lines[run+1].match(/^ */)[0],out=[];
  for(const l of lines.slice(run+1)){if(l.trim()&&!l.startsWith(indent))break;out.push(l.slice(indent.length));}
  return out.join('\n');
}
function publish(t){
  const dir=mkdtempSync(join(tmpdir(),'gd-pages-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  for(const f of readdirSync(ROOT).filter(f=>f.endsWith('.html')))cpSync(join(ROOT,f),join(dir,f));
  cpSync(join(ROOT,'assets'),join(dir,'assets'),{recursive:true});
  execFileSync('bash',['-eo','pipefail','-c',collectStep()],{cwd:dir});
  return {read:f=>readFileSync(join(dir,'_site',f),'utf8'),has:f=>existsSync(join(dir,'_site',f)),
    pages:readdirSync(join(dir,'_site')).filter(f=>f.endsWith('.html')).sort()};
}

test('the github.io home page is the simple page with one button to the Desk',t=>{
  const home=publish(t).read('index.html');
  assert.equal(home,repo('desk-link.html'));
  assert.deepEqual(home.match(/<a [^>]*href="[^"]*"/g),['<a href="https://ghost-dip-desk.onrender.com"']);
});

test('the old launch terminal is published as launch.html',t=>{
  const site=publish(t);
  assert.deepEqual(site.pages,['index.html','launch.html','pumpbot.html','terminal.html']);
  assert.equal(site.read('launch.html'),repo('launch.html'));
});

test('on the site every link to the old launch terminal opens launch.html, and nothing else in those pages changes',t=>{
  const site=publish(t);
  for(const page of ['terminal.html','pumpbot.html']){
    assert.doesNotMatch(site.read(page),/index\.html/,page+' does not send people to the new home page by mistake');
    assert.match(site.read(page),/href="launch\.html"/,page+' links to the launch terminal');
    assert.equal(site.read(page).replaceAll('href="launch.html"','href="index.html"'),repo(page),page+' is otherwise the same file');
  }
});

test('every link between the published pages opens a file that is on the site',t=>{
  const site=publish(t);
  for(const page of site.pages)for(const [,to] of site.read(page).matchAll(/(?:href|src)="([\w./-]+\.(?:html|jpg|js|css))"/g))
    assert.ok(site.has(to),page+' links to '+to+', which is not published');
});

test('RENDER.md says what is really published, and the repository keeps its own index.html',()=>{
  const doc=repo('RENDER.md');
  assert.match(doc,/`desk-link\.html`/);
  assert.match(doc,/launch terminal is at `\/launch\.html`/);
  assert.match(repo('index.html'),/GhostTerminal/,'index.html is still the terminal that ghost-speak-web.html checks');
});
