// node sample-tape.mjs [--dir <folder>] [--day 2026-12-21]
// Writes a SAMPLE tape (made-up prices, one coin, one recorded AI answer) so replay.mjs can be tried where there is no real recording.
// It never writes to ~/.ghost-pump/record. The numbers it gives are about this made-up tape, not about the market.
import os from 'node:os';
import {join} from 'node:path';
import {createRecorder} from './record.mjs';
import {createFeed} from './feed.mjs';
import {tapFeed,installClock,scanPaper,exitFromTrade} from './engine.mjs';
import {book} from './strategy.mjs';

const arg=(a,name)=>{const i=a.indexOf('--'+name);return i>=0?a[i+1]:undefined;};
const W='ABCDEFGHJKLMNPQRSTUV';

export async function makeSample({dir,day='2026-12-21',pass=true,cost=0.001,cash=55}={}){
  const [y,m,d]=day.split('-').map(Number),T0=Date.UTC(y,m-1,d,12,0,0);
  const mint='S'.repeat(40)+'pump';
  const clock=installClock(T0);
  try{
    const rec=createRecorder({dir,now:()=>Date.now()});
    const feed=createFeed(),b=book(cash);
    tapFeed(feed,(t,data)=>rec.record(t,data));
    rec.record('run',{running:true});
    feed.setSolUsd(100);
    for(let i=0;i<24;i++){
      clock.set(T0+i*1000);
      const price=i<20?1e-7*(1+0.004*i):4e-7;
      if(feed.ingest({sig:'sig'+i+'x'.repeat(40),mint,wallet:'W'.repeat(43)+W[i%20],side:'buy',sol:1,tokens:1/price,price,time:Date.now()})&&b.pos?.mint===mint)await exitFromTrade(b,feed,mint,()=>true);
      clock.set(T0+i*1000+500);
      const ai=i===14?[{mint,pass,cost,at:Date.now(),role:'decision',said:pass?'BUY':'WAIT'}]:[];
      await scanPaper({rec,b,feed,dex:[],feedUp:true,running:()=>true,ai});
    }
  }finally{clock.restore();}
  return dir;
}

if(process.argv[1]?.endsWith('sample-tape.mjs')){
  const a=process.argv.slice(2);
  const dir=arg(a,'dir')??join(os.homedir(),'.ghost-pump','sample-record');
  const day=arg(a,'day')??'2026-12-21';
  await makeSample({dir,day,pass:arg(a,'ai')!=='wait',cost:Number(arg(a,'cost')??0.001)});
  console.log('SAMPLE tape (made-up prices) written to '+dir+'\nTry it: node replay.mjs --from '+day+' --to '+day+' --dir '+dir+'\nOptions: --ai wait (recorded AI says WAIT), --cost 0.004');
}
