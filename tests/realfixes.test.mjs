// The four real-money problems of the full scan. Every network answer is made up (realfixes.net.mjs): no order can leave this test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync,sign} from 'node:crypto';
import {b58enc} from '../auth.mjs';
import {book} from '../strategy.mjs';
import {botBook} from '../usdcbot.mjs';
import {USDC,refuse,prepare} from '../usdc.mjs';
import {start,submit,confirm,fresh} from '../usdcdesk.mjs';

const A='A'.repeat(40)+'pump',sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function worker(t,change,env={}){
  const kp=generateKeyPairSync('ed25519'),pub=kp.publicKey.export({format:'der',type:'spki'}).subarray(-32),me=b58enc(pub),secret=b58enc(Buffer.concat([kp.privateKey.export({format:'der',type:'pkcs8'}).subarray(-32),pub])); // made up here
  const dir=mkdtempSync(join(tmpdir(),'gd-realfix-')),state={paper:book(55),live:book(0),ai:{spent:0,pending:null,log:[]},bot:botBook()};
  change(state,me);writeFileSync(join(dir,'state.json'),JSON.stringify(state));
  const child=spawn(process.execPath,['--import','./tests/realfixes.net.mjs','runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_AI:'off',GHOST_FEED:'off',GHOST_RECORD:'off',
    GHOST_LOCK_FILE:join(dir,'l.lock'),GHOST_DATA_DIR:dir,PORT:'0',TRADING_MODE:'live',JUPITER_API_KEY:'k',PUMPPORTAL_API_KEY:'k',BOT_WALLET_SECRET:secret,WALLET_ADDRESS:me,OWNER_WALLET:me,SOLANA_RPC_URL:'http://127.0.0.1:9',...env}});
  let out='';for(const s of [child.stdout,child.stderr])s.on('data',d=>{out+=d;});
  t.after(()=>{child.kill('SIGKILL');rmSync(dir,{recursive:true,force:true});});
  const until=async(what,ms=9000)=>{for(const end=Date.now()+ms;Date.now()<end;await sleep(30))if(await what())return;throw Error('it never came: '+what+'\n'+out);};
  await until(()=>/Hosted desk on port \d+/.test(out));
  const base='http://127.0.0.1:'+/Hosted desk on port (\d+)/.exec(out)[1],c=await (await fetch(base+'/auth/challenge',{method:'POST'})).json();
  const {token}=await (await fetch(base+'/auth/login',{method:'POST',body:JSON.stringify({address:me,nonce:c.nonce,signature:b58enc(sign(null,Buffer.from(c.message),kp.privateKey))})})).json();
  const post=(p,h={})=>fetch(base+p,{method:'POST',headers:{authorization:'Bearer '+token,origin:'https://'+new URL(base).host,...h}}).then(r=>r.json());
  return {out:()=>out,until,post,status:()=>post('/status'),saved:()=>JSON.parse(readFileSync(join(dir,'state.json'),'utf8'))};
}
const solHeld=(s,me)=>Object.assign(s.live,{owner:me,pos:{mint:A,qty:1000,cost:.005,price:.00001,time:Date.now()-60000}});
const botHeld=s=>{s.bot.pos={mint:A,qty:100000,raw:'100000000000',cost:1,price:.00001,time:Date.now()-60000};};

for(const [name,change] of [['real SOL',solHeld],['the USDC bot',botHeld]])test('RM1. '+name+': after a restart nothing real is sent until the owner presses Start, also with GHOST_AUTOSTART=on',async t=>{
  const w=await worker(t,change,{GHOST_AUTOSTART:'on'});await sleep(1200);
  let s=await w.status();assert.equal(s.running,false);assert.doesNotMatch(w.out(),/>>> ORDER|auto start/);
  assert.match(s.plain,/^Stopped\. .*still held.*Start/,'the box says that a real coin waits for Start');
  await w.post('/start');await w.until(()=>/>>> ORDER/.test(w.out()));
});
test('RM1b. the paper desk still starts by itself, on the same armed server',async t=>{
  const w=await worker(t,()=>{},{GHOST_AUTOSTART:'on'}),s=await w.status();assert.equal(s.running,true);assert.equal(s.mode,'paper');assert.doesNotMatch(w.out(),/>>> ORDER/);
});
test('RM2. a real coin bought since the server start keeps the desk in real mode',async t=>{
  const w=await worker(t,s=>{let at=Date.now()-1e8;for(let i=0;i<200;i++)s.paper.log.push({time:at++,mode:'paper',side:'buy',mint:A,qty:100,price:.05,fee:.1},{time:at++,mode:'paper',side:'sell',mint:A,qty:100,price:.07,fee:.1});});
  await w.post('/mode',{'x-risk-ack':'accepted'});assert.equal((await w.status()).mode,'live');
  await w.post('/start');await w.until(()=>w.saved().live.pos,20000);await w.post('/stop');await w.until(async()=>{const s=await w.status();return !s.running&&!s.busy;});await sleep(300);
  await w.post('/mode');const s=await w.status();assert.equal(s.mode,'live',s.message);assert.match(s.message,/Real stays on/);
});
test('RM2b. a real coin that was held at the server start and is sold since then does not keep the desk in real mode',async t=>{
  const w=await worker(t,solHeld);await w.post('/mode');assert.equal((await w.status()).mode,'live','still held');
  await w.post('/start');await w.until(()=>w.saved().live.log.some(f=>f.side==='sell'),20000);await w.post('/stop');await sleep(400);
  if((await w.status()).mode==='live')await w.post('/mode');assert.equal((await w.status()).mode,'paper',(await w.status()).message);
});

const owner='D'.repeat(44),mint='B'.repeat(44),sig='5'.repeat(88),J=d=>({ok:true,json:async()=>d});
const order={inputMint:USDC,outputMint:mint,taker:owner,inAmount:'1000000',outAmount:'5000000',slippageBps:100,transaction:'x'.repeat(200),requestId:'r1'};
const net=decimals=>async(u,o)=>{if(String(u).includes('jup.ag'))return J(order);assert.equal(JSON.parse(o.body).method,'getTokenSupply');if(decimals==null)throw Error('down');return J({result:{value:{amount:'1',decimals}}});};
test('RM3. SOL itself is no coin to buy with this card: its address is refused before anything is asked',async()=>{
  for(const m of ['So11111111111111111111111111111111111111112','So11111111111111111111111111111111111111111','1'.repeat(32)]){
    assert.match(refuse({owner,mint:m,usd:1}),/SOL/,m);let asked=0;assert.equal((await prepare({owner,mint:m,usd:1},'k',async()=>{asked++;throw Error();})).ok,false);assert.equal(asked,0);
  }
});
test('RM3b. USDC that left the wallet counts toward the 5 a day, also when the coin is not seen arriving; once, and it is said',async()=>{
  const bal=(m,ui)=>({owner,mint:m,uiTokenAmount:{uiAmount:ui}}),tx=(out,err=null)=>async()=>J({result:{meta:{err,fee:5000,preTokenBalances:[bal(USDC,10)],postTokenBalances:[bal(USDC,10-out)]},transaction:{message:{accountKeys:[owner]}}}});
  const sent=async()=>{const u=fresh({});assert.ok((await start(u,{owner,mint,usd:1},'k',net(6))).ok);assert.ok((await submit(u,{requestId:'r1',signed:'a'.repeat(300)},async()=>J({result:sig}))).ok);return u;};
  const u=await sent(),both=await Promise.all([confirm(u,await tx(1)),confirm(u,await tx(1))]);
  assert.equal(u.spent,1,'counted once');assert.equal(u.open,null);assert.match(both[0].why,/1 USDC left your wallet/);assert.doesNotMatch(both[0].why,/nothing was bought/);assert.equal(u.log.length,0,'no made-up receipt');
  for(const x of [tx(0),tx(1,'X')]){const v=await sent(),r=await confirm(v,x);assert.equal(v.spent,0);assert.match(r.why,/nothing was bought/);}
});
test('RM4. the amount shown before signing uses the coin\'s own decimals, and no amount is shown when they are unknown',async()=>{
  for(const [decimals,tokens] of [[6,5],[9,.005],[5,50],[0,5e6],[null,null],['6',null]])assert.equal((await prepare({owner,mint,usd:1},'k',net(decimals))).order.tokens,tokens,'decimals '+decimals);
  const page=readFileSync(new URL('../deskpage.mjs',import.meta.url),'utf8'),a=page.indexOf('const swapLine='),src=page.slice(a,page.indexOf('\n',a));assert.ok(a>0);
  const line=new Function(src+'\nreturn swapLine;')();
  assert.match(line({usdc:1,tokens:.005,slippageBps:100}),/1 USDC → 0\.00500000 tokens/);assert.doesNotMatch(line({usdc:1,tokens:null,slippageBps:100}),/null|NaN|tokens/);assert.match(line({usdc:1,tokens:null,slippageBps:100}),/wallet shows how many/);
});
test('RM5. a Jupiter key with a line break in the middle never keeps the desk down while a real coin is held: the page comes up and says what is wrong',async t=>{
  const w=await worker(t,botHeld,{JUPITER_API_KEY:'made-up-\nkey-123'}),s=await w.status();assert.equal(s.bot.on,true);assert.equal(s.running,false);assert.equal(s.bot.armed,false,'no new real buy with it');
  assert.match(s.setup.find(r=>r.id==='jupiter').say,/space/);assert.match(s.setup.find(r=>r.id==='real').say,/^ON/);assert.doesNotMatch(w.out(),/made-up-|key-123/);
});
test('RM6. the set-up card of the running worker: real USDC on is called on',async t=>{
  const w=await worker(t,botHeld);await w.post('/start');const s=await w.status();assert.equal(s.bot.on,true);assert.match(s.setup.find(r=>r.id==='real').say,/^ON.*USDC/);
});
