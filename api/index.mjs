// Vercel wrapper for the hosted desk. Vercel runs this file as a function instead of `node runner.mjs --desk`.
// It starts the real worker as a child process once per warm function instance and passes each request to its desk.
// What Vercel cannot give: a process that never stops and a disk that never resets. The worker lives only while a request
// keeps the instance warm, and its saved state lives in the instance's temp folder, so it starts fresh after a cold start.
// Paper numbers here are a live view, not a record. For a bot that must keep running, use the always-on host (render.yaml).
// vercel.json lists the worker, the desk code and the vendor files in includeFiles: they are shipped inside this bundle.
import {spawn} from 'node:child_process';
import {existsSync,rmSync} from 'node:fs';
import http from 'node:http';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

export const config={maxDuration:60};

// The worker file inside this function's own bundle (next to the desk code), never a path from the request.
export const runnerPath=fileURLToPath(new URL('../runner.mjs',import.meta.url));

// Where the worker file really is: next to the desk code in the bundle (the bundle keeps the project layout), or at the
// project root the function runs from. The same file, two ways to name it: whichever exists is used to start the worker.
export function findRunner(){
  for(const p of [runnerPath,join(process.cwd(),'runner.mjs')])if(existsSync(p))return p;
  return null;
}

let child=null,starting=null,port=null,held=null;

// The address the desk must see. Vercel sends every address here as /api/index?p=<address> and keeps the visitor's own
// query string beside it, so everything except `p` goes on to the desk unchanged (byte for byte: no re-encoding).
export function deskPath(url){
  const [addr,query='']=String(url).split('?');
  let p=null;const rest=[];
  for(const pair of query.split('&').filter(Boolean)){
    const eq=pair.indexOf('='),key=eq<0?pair:pair.slice(0,eq);
    if(key!=='p'){rest.push(pair);continue;}
    if(p===null){const raw=eq<0?'':pair.slice(eq+1);try{p=decodeURIComponent(raw);}catch{p=raw;}}
  }
  const path=p!==null&&p!==''?'/'+p.replace(/^\/+/,''):addr.replace(/^\/api\/index/,'');
  return (path||'/')+(rest.length?'?'+rest.join('&'):'');
}

// Starts `node runner.mjs --desk` and resolves with the port its desk listens on. Never resolves twice.
// A worker that is already up is reused: every request goes to the same desk, never to a second one.
// A start that fails (missing file, slow start, the worker exits) clears itself: the child is killed and the next
// request tries again, instead of being handed the same rejected promise for the life of the instance.
export function startWorker(env=process.env,{timeoutMs=20000,run=spawn}={}){
  if(child&&port!==null)return Promise.resolve(port); // its exit handler clears both, so a dead worker is never reused
  if(starting)return starting;
  starting=new Promise((resolve,reject)=>{
    const file=findRunner();
    if(!file){starting=null;return reject(Error('The worker file is not in this bundle: '+runnerPath+' or '+join(process.cwd(),'runner.mjs')));}
    const data=join(tmpdir(),'ghost-dip-'+process.pid),lock=join(data,'worker.lock');
    // No worker of this instance is running (see above), so a lock left behind by one that was killed is stale: clear it,
    // or the new worker refuses to start. The folder and lock belong to this instance only.
    rmSync(lock,{force:true});
    const c=run(process.execPath,[file,'--desk'],{cwd:dirname(file),
      // A lock and a data folder of this instance only: two instances must never share one state file.
      env:{...env,GHOST_HOSTED:'on',GHOST_DATA_DIR:data,GHOST_LOCK_FILE:lock,PORT:'0',GHOST_RECORD:'off'},
      stdio:['ignore','pipe','pipe']});
    child=c;held={c,env,timeoutMs,run};
    let out='',done=false;
    const finish=(err,value)=>{
      // Already settled and this worker has now exited or been killed: forget it, but only if it is still the current one,
      // so a late event from an old worker never clears a newer one.
      if(done){if(err&&child===c){child=null;port=null;}return;}
      done=true;clearTimeout(timer);starting=null;held=null;
      if(err){try{c.kill('SIGKILL');}catch{}if(child===c)child=null;reject(err);}else{port=value;resolve(value);}
    };
    const timer=setTimeout(()=>finish(Error('The worker did not start within '+Math.round(timeoutMs/1000)+' seconds: '+out.slice(-300))),timeoutMs);
    // The runner prints "Hosted desk on port N" once the desk is listening.
    const read=d=>{out+=d;const m=/Hosted desk on port (\d+)/.exec(out);if(m)finish(null,Number(m[1]));};
    c.stdout.on('data',read);c.stderr.on('data',read);
    c.on('exit',code=>finish(Error('The worker stopped (code '+code+'): '+out.slice(-300))));
  });
  return starting;
}
export function stopWorker(){child?.kill('SIGKILL');child=null;starting=null;held=null;port=null;}

export default async function handler(req,res){
  let p;
  try{p=await startWorker();}catch(e){res.statusCode=503;res.setHeader('Content-Type','text/plain');return res.end(String(e.message));}
  const up=http.request({host:'127.0.0.1',port:p,method:req.method,path:deskPath(req.url),headers:req.headers},r=>{
    res.writeHead(r.statusCode,r.headers);r.pipe(res);
  });
  up.on('error',e=>{if(!res.headersSent)res.writeHead(502,{'Content-Type':'text/plain'});res.end('The desk could not be reached: '+e.message);});
  req.pipe(up);
}
