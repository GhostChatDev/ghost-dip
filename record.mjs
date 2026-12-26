// Recorder for upgrade 1. Every event the bot sees is appended to one file per UTC day in ~/.ghost-pump/record/:
//   {"t": time we received it (ms), "type": "token"|"trade"|"kept"|"sol"|"tick"|"run", "data": {...}}
// Old days are gzip-compressed; when the folder is over the cap the oldest days are deleted first (today is never deleted).
// When today alone reaches the cap, nothing more is saved until tomorrow.
// With keepBytes (the desk's own recording) it works differently: at the cap all of it is cleared but the newest part, and it goes on at once.
// A write that fails is counted and never stops the bot. Pure file code: no network.
import fs from 'node:fs';
import {join} from 'node:path';
import zlib from 'node:zlib';
import {pipeline} from 'node:stream/promises';

export const KEEP=2e7; // the owner's rule: at 450 MB it is cleared, and only the newest 20 MB stay
export const DEFAULT_CAP=4.5e8; // 450 MB: the hosted desk has a 1 GB disk, and a full disk stops the bot; a named setting (env GHOST_RECORD_CAP_BYTES in runner.mjs)
const dayOf=t=>new Date(t).toISOString().slice(0,10);
const DAY=/^(\d{4}-\d{2}-\d{2})\.jsonl(\.gz)?$/;

export function fmtBytes(n){
  const u=['B','KB','MB','GB','TB'];let i=0;
  while(n>=1000&&i<u.length-1){n/=1000;i++;}
  return (i?n.toFixed(1):String(Math.round(n)))+' '+u[i];
}
// The line the desk shows. null = the recorder is off.
export const recLine=i=>!i?'Not recording (GHOST_RECORD=off).':
  'Recording: '+fmtBytes(i.bytes)+' of '+fmtBytes(i.cap)+' cap · '+i.files+' day file(s)'+(i.keep?' · at the cap only the newest '+fmtBytes(i.keep)+' stay':'')+(i.full?' · full for today, goes on tomorrow':'')+(i.errors?' · '+i.errors+' write error(s)':'');

function files(dir){
  const by=new Map();
  for(const f of fs.readdirSync(dir)){
    const m=DAY.exec(f);if(!m)continue;
    const cur=by.get(m[1]);
    if(!cur||!m[2])by.set(m[1],{day:m[1],name:f,gz:!!m[2]}); // if both exist, the plain file is the complete one
  }
  return [...by.values()].sort((a,b)=>a.day<b.day?-1:1);
}

export function createRecorder({dir,now=()=>Date.now(),capBytes=DEFAULT_CAP,keepBytes=0}={}){
  const keep=Math.min(keepBytes,capBytes/2);
  let errors=0,made=false,size=null,full='',tidying=null,packed=''; // size = bytes on the disk; full = the day that reached the cap by itself
  const bad=()=>{errors++;};
  const measure=()=>files(dir).reduce((a,f)=>a+fs.statSync(join(dir,f.name)).size,0);
  // Packs a finished day piece by piece: a big day must not have to fit in the server's memory (512 MB).
  const pack=src=>{
    const tmp=src+'.gz.tmp',from=fs.openSync(src,'r'),part=Buffer.alloc(4e6);
    try{fs.writeFileSync(tmp,'',{mode:0o600});let n,any=false;while((n=fs.readSync(from,part))||!any){fs.appendFileSync(tmp,zlib.gzipSync(part.subarray(0,n)));any=true;}}finally{fs.closeSync(from);}
    fs.renameSync(tmp,src+'.gz');fs.rmSync(src);
  };
  // The newest `keep` bytes stay: whole newer days first, then the end of the day that does not fit (from a whole line on). The rest goes.
  const clear=()=>{
    let left=keep;
    for(const f of files(dir).reverse()){
      const src=join(dir,f.name),n=fs.statSync(src).size;
      if(n<=left){left-=n;continue;}
      if(f.gz||left<1){fs.rmSync(src);left=0;continue;}
      const part=Buffer.alloc(Math.floor(left)),from=fs.openSync(src,'r'),tmp=src+'.gz.tmp';let got=0,k;
      try{while(got<part.length&&(k=fs.readSync(from,part,got,part.length-got,n-part.length+got)))got+=k;}finally{fs.closeSync(from);}
      fs.writeFileSync(tmp,part.subarray(part.indexOf(10)+1,got),{mode:0o600});fs.renameSync(tmp,src);left=0;
    }
  };
  return {
    // maintain() for a running server: a big day is packed bit by bit beside the other work. One at a time; the same promise until done.
    tidy(){
      return tidying??=(async()=>{
        try{
          const today=dayOf(now());
          for(const f of fs.existsSync(dir)?fs.readdirSync(dir):[]){
            if(f.endsWith('.jsonl.gz.tmp')){fs.rmSync(join(dir,f),{force:true});continue;} // left by a restart
            const m=/^(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(f);if(!m||m[1]>=today)continue;
            const src=join(dir,f),tmp=src+'.gz.tmp';
            try{await pipeline(fs.createReadStream(src),zlib.createGzip(),fs.createWriteStream(tmp,{mode:0o600}));if(fs.existsSync(src)){fs.renameSync(tmp,src+'.gz');fs.rmSync(src);}else fs.rmSync(tmp,{force:true});}
            catch{bad();fs.rmSync(tmp,{force:true});}
          }
        }catch{bad();}
        await null;tidying=null;this.maintain(0,false);
      })();
    },
    // Says true when the line was written. `at` = the time the event really happened, when that is earlier than now (a scan stamped at its start).
    record(type,data,at=undefined){
      try{
        if(!made){fs.mkdirSync(dir,{recursive:true,mode:0o700});made=true;}
        const t=Number.isFinite(at)?at:now();
        const line=JSON.stringify({t,type,data})+'\n',bytes=Buffer.byteLength(line),today=dayOf(now());
        if(full===today)return;
        size??=measure();
        if(size+bytes>capBytes&&!tidying){
          // A finished day still lies there unpacked: packing it makes room, beside the other work (tried once a day). Until that is done
          // the folder may be a little over its limit; tidy() then deletes the oldest days.
          if(!keep&&packed!==today&&fs.readdirSync(dir).some(f=>/^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f)&&f.slice(0,10)<today)){packed=today;void this.tidy();}
          else{this.maintain(bytes,false);if(size+bytes>capBytes){full=today;return;}}
        }
        // A scan that began before midnight must not start a second file for a day that is packed already.
        const day=dayOf(t)!==today&&(tidying||fs.existsSync(join(dir,dayOf(t)+'.jsonl.gz'))&&!fs.existsSync(join(dir,dayOf(t)+'.jsonl')))?today:dayOf(t);
        fs.appendFileSync(join(dir,day+'.jsonl'),line,{mode:0o600});size+=bytes;full='';return true;
      }catch{bad();}
    },
    // Compress finished days, then delete the oldest days while over the cap. Never touches today's file.
    maintain(room=0,packs=!tidying){ // room = bytes about to be added; packs: not while tidy() does it (its files stay)
      try{
        const today=dayOf(now());
        for(const f of packs?fs.readdirSync(dir):[]){
          if(/^\d{4}-\d{2}-\d{2}\.jsonl\.gz\.tmp$/.test(f)){fs.rmSync(join(dir,f),{force:true});continue;} // left by a restart
          const m=/^(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(f);
          if(!m||m[1]>=today)continue;
          try{pack(join(dir,f));}catch{bad();fs.rmSync(join(dir,f+'.gz.tmp'),{force:true});} // a full disk: still go on to the deleting below
        }
        const list=files(dir);let total=measure();
        if(keep&&!tidying){if(total+room>capBytes)clear();size=measure();return;}
        for(const f of list){
          if(total+room<=capBytes||f.day>=today)break;
          total-=fs.statSync(join(dir,f.name)).size;fs.rmSync(join(dir,f.name));
        }
        size=total;
      }catch{bad();}
    },
    info(){
      try{const l=files(dir);return {bytes:l.reduce((a,f)=>a+fs.statSync(join(dir,f.name)).size,0),cap:capBytes,keep,files:l.length,errors,full:full===dayOf(now())};}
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
