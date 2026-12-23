// Checks what the GitHub Pages workflow would publish. Run: node --test tests/pages-publish.test.mjs
// It copies the repository into a temporary folder, runs the shell block of the
// "Collect site files" step in .github/workflows/pages.yml there with the real files,
// and looks at the _site folder it made. Nothing in the repository is touched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const ROOT=fileURLToPath(new URL('..',import.meta.url)).replace(/[\\/]+$/,'');

// The run: | block of the "Collect site files" step in pages.yml, and nothing else.
function collectBlock(){
  const text=fs.readFileSync(join(ROOT,'.github','workflows','pages.yml'),'utf8');
  const lines=text.split(/\r?\n/);
  const at=lines.findIndex(l=>/^\s*-\s+name:\s*Collect site files\s*$/.test(l));
  assert.ok(at>=0,'.github/workflows/pages.yml has no "Collect site files" step');
  let i=at+1;
  while(i<lines.length&&!/^\s*run:\s*\|\s*$/.test(lines[i]))i++;
  assert.ok(i<lines.length,'the "Collect site files" step has no run: | shell block');
  const indent=lines[i].match(/^\s*/)[0].length;
  const block=[];
  for(i++;i<lines.length;i++){
    const line=lines[i];
    if(line.trim()===''){block.push('');continue;}
    const own=line.match(/^\s*/)[0].length;
    if(own<=indent&&!/^\s*#/.test(line))break;
    block.push(line);
  }
  return block.join('\n')+'\n';
}

// Copies the repository to a temporary folder, then runs the workflow's shell block there.
// The same big folders and build outputs are left out so the copy stays quick and clean.
function published(t){
  const dir=fs.mkdtempSync(join(os.tmpdir(),'ghost-pages-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.cpSync(ROOT,dir,{recursive:true,filter:src=>{
    const rel=src.slice(ROOT.length).replace(/\\/g,'/').replace(/^\//,'');
    if(!rel)return true;
    const top=rel.split('/')[0];
    return !['.git','_site','node_modules','ghost-screenshots'].includes(top);
  }});
  const block=collectBlock();
  const run=spawnSync('bash',['--noprofile','--norc','-eo','pipefail','-c',block],{cwd:dir,encoding:'utf8'});
  assert.equal(run.status,0,'the "Collect site files" block failed: '+(run.stderr||run.stdout||run.error));
  const site=join(dir,'_site');
  assert.ok(fs.existsSync(site),'the "Collect site files" block did not make a _site folder');
  return {site};
}

// The only change a published page may get: its link to the old launch terminal
// (href="index.html") becomes href="launch.html", because home is the Desk link now.
const launchSafe=html=>html.replace(/href="index\.html"/g,'href="launch.html"');
const launchLinks=html=>(html.match(/href="index\.html"/g)||[]).length;

test('P1. the Pages site: Desk link at home, old launch terminal at launch.html, launch links open launch.html',t=>{
  const {site}=published(t);
  const files=fs.readdirSync(site).filter(f=>f.endsWith('.html')).sort();
  const read=f=>fs.readFileSync(join(site,f),'utf8');

  // 1. Home page is the small one-button Desk page, not the launch terminal.
  assert.ok(files.includes('index.html'),'the site has no index.html: '+files.join(', '));
  const home=read('index.html');
  const link=fs.readFileSync(join(ROOT,'desk-link.html'),'utf8');
  assert.equal(launchSafe(home),launchSafe(link),'the home page on Pages must be desk-link.html');
  assert.match(home,/href="https:\/\/ghost-dip-desk\.onrender\.com"/,'the home page keeps the button to the hosted Desk');

  // 2. The old launch terminal is published, as launch.html, from the repository's index.html.
  assert.ok(files.includes('launch.html'),'launch.html is missing from the published site ('+files.join(', ')+')');
  const src=fs.readFileSync(join(ROOT,'index.html'));
  const launch=fs.readFileSync(join(site,'launch.html'));
  assert.ok(Buffer.compare(launch,src)===0||launchSafe(launch.toString('utf8'))===launchSafe(src.toString('utf8')),
    'launch.html must be the repository index.html (only a href="index.html" to href="launch.html" rewrite is allowed)');

  // 3. terminal.html and pumpbot.html are published, and their link to the old launch
  //    terminal opens launch.html instead of the Desk home page.
  for(const name of ['terminal.html','pumpbot.html']){
    assert.ok(files.includes(name),name+' is missing from the published site ('+files.join(', ')+')');
    const page=read(name);
    const repo=fs.readFileSync(join(ROOT,name),'utf8');
    assert.equal(launchSafe(page),launchSafe(repo),name+' on the site must match the repository file');
    assert.equal(launchLinks(page),0,name+' on the site still links to index.html (the Desk home) where the launch terminal was meant');
    assert.match(page,/href="launch\.html"/,name+' on the site must link to the launch terminal as launch.html');
    assert.ok(launchLinks(repo)>0||/href="launch\.html"/.test(repo),name+' in the repository no longer links to the launch terminal at all');
  }
});
