// node replay.mjs --from 2026-12-19 --to 2026-12-21 --rules rules.json [--cash 55] [--dir <record folder>]
// Runs the same decision code the live paper bot runs (engine.mjs) over recorded data, in the order received.
// Read-only: it never writes state.json and never touches the network or any wallet.
import fs from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {iterEvents} from './record.mjs';
import {replayRun,loadRules,formatReplay} from './engine.mjs';

const arg=(a,name)=>{const i=a.indexOf('--'+name);return i>=0?a[i+1]:undefined;};
const isDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s));

// Returns {code,text}. Pure apart from reading files, so a test can call it.
export async function main(argv,{dir=join(process.env.GHOST_DATA_DIR||join(homedir(),'.ghost-pump'),'record')}={}){
  const from=arg(argv,'from'),to=arg(argv,'to'),rulesFile=arg(argv,'rules'),cash=Number(arg(argv,'cash')??55);
  const folder=arg(argv,'dir')??dir;
  if(!isDay(from)||!isDay(to)||from>to)return {code:2,text:'Usage: node replay.mjs --from YYYY-MM-DD --to YYYY-MM-DD [--rules file.json] [--cash 55]\nBoth days are required and --from must not be after --to.'};
  if(!(cash>0))return {code:2,text:'--cash must be a number above 0.'};
  let rulesText=null;
  if(rulesFile){try{rulesText=fs.readFileSync(rulesFile,'utf8');}catch{return {code:2,text:'Cannot read the rules file: '+rulesFile};}}
  const rules=loadRules(rulesText);
  if(rules.error)return {code:2,text:'Rules file refused: '+rules.error};
  const events=[...iterEvents(folder,{from,to})];
  if(!events.length)return {code:1,text:'No recorded events between '+from+' and '+to+' in '+folder+'. Run the desk first so it can record.'};
  return {code:0,text:formatReplay(await replayRun(events,{sets:rules.sets,cash,books:true}))};
}

if(import.meta.url===new URL(process.argv[1]??'','file://').href||process.argv[1]?.endsWith('replay.mjs')){
  const r=await main(process.argv.slice(2));
  (r.code?console.error:console.log)(r.text);
  process.exitCode=r.code;
}
