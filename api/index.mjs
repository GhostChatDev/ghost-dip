// Vercel wrapper for the hosted desk. Vercel runs this file as a function instead of `node runner.mjs --desk`.
// It starts the real worker as a child process once per warm function instance and passes each request to its desk.
// What Vercel cannot give: a process that never stops and a disk that never resets. The worker lives only while a request
// keeps the instance warm, and its saved state lives in the instance's temp folder, so it starts fresh after a cold start.
// Paper numbers here are a live view, not a record. For a bot that must keep running, use the always-on host (render.yaml).
import {spawn} from 'node:child_process';
import http from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

export const config={maxDuration:60};

let child=null,starting=null,port=null;
const root=new URL('..',import.meta.url);

// Starts `node runner.mjs --desk` and resolves with the port its desk listens on. Never resolves twice.
export function startWorker(env=process.env){
  if(starting)return starting;
  starting=new Promise((resolve,reject)=>{
    const data=join(tmpdir(),'ghost-dip-'+process.pid);
    const c=spawn(process.execPath,['runner.mjs','--desk'],{cwd:root,
      // A lock and a data folder of this instance only: two instances must never share one state file.
      env:{...env,GHOST_HOSTED:'on',GHOST_DATA_DIR:data,GHOST_LOCK_FILE:join(data,'worker.lock'),PORT:'0',GHOST_RECORD:'off'},
      stdio:['ignore','pipe','pipe']});
    child=c;
    let out='';
    const timer=setTimeout(()=>reject(Error('The worker did not start within 20 seconds: '+out.slice(-300))),20000);
    // The runner prints "Hosted desk on port N" once the desk is listening.
    const read=d=>{out+=d;const m=/Hosted desk on port (\d+)/.exec(out);if(m){clearTimeout(timer);port=Number(m[1]);resolve(port);}};
    c.stdout.on('data',read);c.stderr.on('data',read);
    c.on('exit',code=>{clearTimeout(timer);starting=null;child=null;port=null;reject(Error('The worker stopped (code '+code+'): '+out.slice(-300)));});
  });
  return starting;
}
export function stopWorker(){child?.kill('SIGKILL');child=null;starting=null;port=null;}

// Vercel rewrites every address to /api/index?p=<the address asked for> (vercel.json), so the desk sees its own paths.
export default async function handler(req,res){
  let p;
  try{p=await startWorker();}catch(e){res.statusCode=503;res.setHeader('Content-Type','text/plain');return res.end(String(e.message));}
  const asked=typeof req.query?.p==='string'&&req.query.p?('/'+req.query.p.replace(/^\/+/,'')):'/';
  const up=http.request({host:'127.0.0.1',port:p,method:req.method,path:asked,headers:req.headers},r=>{
    res.writeHead(r.statusCode,r.headers);r.pipe(res);
  });
  up.on('error',e=>{if(!res.headersSent)res.writeHead(502,{'Content-Type':'text/plain'});res.end('The desk could not be reached: '+e.message);});
  req.pipe(up);
}
