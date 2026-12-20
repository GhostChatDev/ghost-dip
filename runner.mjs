import fs from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {book,positive,review,scan,step,day} from './strategy.mjs';
import {armed,rpc,send,settle} from './wallet.mjs';

const env=process.env, dir=join(homedir(),'.ghost-pump');
const file=join(dir,'state.json'), lock=join(dir,'worker.lock');
process.umask(0o077);
fs.mkdirSync(dir,{recursive:true,mode:0o700});
try {fs.writeFileSync(lock,String(process.pid),{flag:'wx'});}
catch {console.error('Cannot lock worker. Check permissions and existing process before recovery.');process.exit(1);}
process.on('exit',()=>fs.rmSync(lock,{force:true}));
const initial=Number(env.PAPER_USD??55);
const state=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):
  {paper:book(initial),live:book(0),ai:{spent:0,pending:null,log:[]}};
if(!positive(state.paper.cash)||!state.live||!state.ai)throw Error('Invalid state or PAPER_USD');
function save(){
  try {
    fs.writeFileSync(file+'.new',JSON.stringify(state),{flush:true});
    fs.renameSync(file+'.new',file);
  } catch {console.error('Cannot save. Stop and reconcile before restarting.');process.exit(1);}
}
save();
const dashboard=process.argv.includes('--desk');
const terminal=dashboard?null:createInterface({input:process.stdin,output:process.stdout});
let server, sample=[], at=null, message='Ready — paper only';
let live=false, paid=false, running=false, busy=false, confirming=false, closing=false;
let balance=null;
const say=value=>{
  if(typeof value==='string')message=value;
  console.log(live?'[REAL SOL]':'[PAPER USD]',value);
};
function status(){
  const b=live?state.live:state.paper;
  say({running,balance:live?balance??'not refreshed':b.cash,position:b.pos?.mint??'none',
    pending:b.pending?.signature??(b.pending?'check wallet':'none'),daily:b.day===day()?b.daily:0,
    halted:!!b.halted,ai:paid?'paid review':'rules only',aiUSD:state.ai.spent,unknownCharge:!!state.ai.pending});
  if(!live&&(state.live.pos||state.live.pending))console.warn('[REAL SOL] Unmanaged position or order. Check wallet now.');
}
function stop(){running=false;confirming=false;}
async function tick(){
  if(!running||busy)return;
  busy=true;
  const b=live?state.live:state.paper;
  const enabled=()=>running&&live&&!closing;
  try {
    if(live){
      if(b.pending){
        const filled=await settle(b,env);save();balance=null;
        say(filled?'Finalized fill recorded':'Waiting for finality — no resubmission');return;
      }
      const result=await rpc('getBalance',[env.WALLET_ADDRESS,{commitment:'finalized'}]);
      if(!Number.isSafeInteger(result.value)||result.value<0)throw Error('Invalid balance');
      balance=result.value/1e9;
      if(!running)return;
      if(!b.pos&&(balance<0.01||b.entryDay===day()||b.halted)){say('Buy locked: balance, daily limit or halt');return;}
    }
    const rows=await scan(b.pos?[b.pos.mint]:[]);
    if(dashboard){sample=rows;at=Date.now();}
    const approve=q=>!paid||review(state.ai,q,env.OPENROUTER_API_KEY,save);
    const refresh=async mint=>(await scan([mint]))[0];
    const order=(q,side,why)=>send(b,q,side,why,env,enabled,save);
    const result=await step(b,rows,approve,refresh,()=>running,live?order:null);
    save();say(b.pending?'Submitted, awaiting confirmation':result);
    if(paid&&state.ai.spent+0.01>0.10)say('AI cap: no further entries with AI. Exits still run.');
  } catch {
    if(b.pending||state.ai.pending){stop();say('Stopped: check pending order or AI charge before proceeding.');}
    else say('Data unavailable. No new order. Check open positions; retry next cycle.');
  } finally {busy=false;if(!running)live=false;}
}
const timer=setInterval(tick,15000);
function shutdown(){stop();closing=true;clearInterval(timer);terminal?.close();server?.close();}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
if(dashboard){
  if(state.live.pos||state.live.pending)throw Error('Reconcile real wallet before running the paper desk');
  const {desk,report}=await import('./desk.mjs');
  const local=await desk(Number(env.PORT??3000),()=>({
    ...report(state.paper,sample),at,message,running,busy,ai:state.ai.spent
  }),cmd=>{
    if(cmd==='stop'){stop();say('Paused. No liquidation.');}
    else if(cmd==='start'&&!closing&&!busy&&!running){running=true;say('Scanning');void tick();}
  });
  server=local.server;
  if(process.stdout.isTTY)console.log('Private paper session — never share:',local.url);
  else {
    fs.writeFileSync(join(dir,'desk.url'),local.url,{mode:0o600});
    console.log('Private paper link in ~/.ghost-pump/desk.url');
  }
}else{
terminal.on('SIGINT',shutdown);
terminal.on('close',()=>{closing=true;stop();clearInterval(timer);});
terminal.on('line',raw=>{
  const cmd=raw.trim();
  if(closing)return;
  if(cmd==='quit')return shutdown();
  if(cmd==='stop'){stop();live=busy&&live;say('Stopped. Submitted orders may still fill. No automatic liquidation.');return;}
  if(cmd==='status')return status();
  if(running||busy)return say('Stop and wait for the current request to finish first.');
  if(confirming){
    confirming=false;
    live=cmd==='[x] I read the risks and accept REAL SOL'&&armed(env)&&!!process.stdin.isTTY;
    return say(live?'Armed. Type start to run.':'Not armed.');
  }
  if(cmd==='paper'){live=false;return status();}
  if(cmd==='ai off'){paid=false;return status();}
  if(cmd==='ai on'){
    if(!env.OPENROUTER_API_KEY||state.ai.pending||state.ai.spent+0.01>0.10)return say('Missing key, unknown charge or AI cap reached.');
    paid=true;return status();
  }
  if(cmd==='live'){
    live=false;
    if(!armed(env)||!process.stdin.isTTY||state.live.owner&&state.live.owner!==env.WALLET_ADDRESS)return say('Live locked: check server settings, wallet and interactive terminal.');
    if(state.paper.log.filter(t=>t.side==='sell').length<200)return say('Live locked: 200 paper closes required.');
    console.log(fs.readFileSync(new URL('./RISKS.md',import.meta.url),'utf8'));
    confirming=true;return say('After independent review, type exactly: [x] I read the risks and accept REAL SOL');
  }
  if(cmd==='start'){
    if(live&&!armed(env))return say('Live locked.');
    running=true;say('Started');void tick();return;
  }
  say('Commands: start | status | stop | paper | ai on (paid) | ai off | live | quit');
});
status();say('Type start to scan. ai on enables paid OpenRouter calls. Type help for commands.');
}
