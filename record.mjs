// Recorder for upgrade 1. Every event the bot sees is appended to one file per UTC day in ~/.ghost-pump/record/:
//   {"t": time we received it (ms), "type": "token"|"trade"|"sol"|"tick"|"run", "data": {...}}
// Old days are gzip-compressed; when the folder is over the cap the oldest days are deleted first (today is never deleted).
// A write that fails is counted and never stops the bot. Pure file code: no network.
import fs from 'node:fs';
import {join} from 'node:path';
import zlib from 'node:zlib';

export const DEFAULT_CAP=2e9; // 2 GB, a named setting (env GHOST_RECORD_CAP_BYTES in runner.mjs)
const dayOf=t=>new Date(t).toISOString().slice(0,10);
const DAY=/^(\d{4}-\d{2}-\d{2})\.jsonl(\.gz)?$/;

export function fmtBytes(n){
  const u=['B','KB','MB','GB','TB'];let i=0;
  while(n>=1000&&i<u.length-1){n/=1000;i++;}
  return (i?n.toFixed(1):String(Math.round(n)))+' '+u[i];
}
// The line the desk shows. null = the recorder is off.
export const recLine=i=>!i?'Not recording (GHOST_RECORD=off).':
  'Recording: '+fmtBytes(i.bytes)+' of '+fmtBytes(i.cap)+' cap · '+i.files+' day file(s)'+(i.errors?' · '+i.errors+' write error(s)':'');

function files(dir){
  const by=new Map();
  for(const f of fs.readdirSync(dir)){
    const m=DAY.exec(f);if(!m)continue;
    const cur=by.get(m[1]);
    if(!cur||!m[2])by.set(m[1],{day:m[1],name:f,gz:!!m[2]}); // if both exist, the plain file is the complete one
  }
  return [...by.values()].sort((a,b)=>a.day<b.day?-1:1);
}

export function createRecorder({dir,now=()=>Date.now(),capBytes=DEFAULT_CAP}={}){
  let errors=0,made=false;
  const bad=()=>{errors++;};
  return {
    // `at` = the time the event really happened, when that is earlier than now (a scan stamped at its start).
    record(type,data,at=undefined){
      try{
        if(!made){fs.mkdirSync(dir,{recursive:true,mode:0o700});made=true;}
        const t=Number.isFinite(at)?at:now();
        fs.appendFileSync(join(dir,dayOf(t)+'.jsonl'),JSON.stringify({t,type,data})+'\n',{mode:0o600});
      }catch{bad();}
    },
    // Compress finished days, then delete the oldest days while over the cap. Never touches today's file.
    maintain(){
      try{
        const today=dayOf(now());
        for(const f of fs.readdirSync(dir)){
          const m=/^(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(f);
          if(!m||m[1]>=today)continue;
          const src=join(dir,f);
          fs.writeFileSync(src+'.gz.tmp',zlib.gzipSync(fs.readFileSync(src)),{mode:0o600});
          fs.renameSync(src+'.gz.tmp',src+'.gz');fs.rmSync(src);
        }
        let list=files(dir),total=list.reduce((a,f)=>a+fs.statSync(join(dir,f.name)).size,0);
        for(const f of list){
          if(total<=capBytes||f.day>=today)break;
          total-=fs.statSync(join(dir,f.name)).size;fs.rmSync(join(dir,f.name));
        }
      }catch{bad();}
    },
    info(){
      try{const l=files(dir);return {bytes:l.reduce((a,f)=>a+fs.statSync(join(dir,f.name)).size,0),cap:capBytes,files:l.length,errors};}
      catch{return {bytes:0,cap:capBytes,files:0,errors};}
    }
  };
}

// Events in the order received, day by day. from/to are 'YYYY-MM-DD' (both included). Lines that do not parse are skipped.
export function* iterEvents(dir,{from='0000-00-00',to='9999-99-99'}={}){
  let list;
  try{list=files(dir);}catch{return;}
  for(const f of list){
    if(f.day<from||f.day>to)continue;
    let text;
    try{const raw=fs.readFileSync(join(dir,f.name));text=(f.gz?zlib.gunzipSync(raw):raw).toString('utf8');}catch{continue;}
    for(const line of text.split('\n')){
      if(!line)continue;
      try{const e=JSON.parse(line);if(Number.isFinite(e?.t)&&typeof e.type==='string')yield e;}catch{/* a half-written line */}
    }
  }
}
export const readEvents=(dir,range)=>[...iterEvents(dir,range)];
