import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {desk} from '../desk.mjs';
import {deskPage} from '../deskpage.mjs';

const src=()=>deskPage.slice(deskPage.lastIndexOf('<script>')+8,deskPage.lastIndexOf('</script>'));

// Point 5: a body over 20,000 characters must get an answer. Before, the request was destroyed and the handler never settled.
test('an oversized body gets 413 instead of hanging',async t=>{
  const {server,url}=await desk(0,()=>({cash:55}),()=>{},{auth:{challenge:()=>({nonce:'n',message:'m'}),login:()=>null,isSession:()=>false}});
  t.after(()=>server.close());
  const u=new URL(url);
  const big=JSON.stringify({key:'x'.repeat(30000)});
  const answer=async path=>{
    const ac=new AbortController();
    const timer=setTimeout(()=>ac.abort(),3000);
    // The private desk answers only its own page, so the request carries the page's own Origin, as a browser sends it.
    try{return (await fetch(u.origin+path,{method:'POST',headers:{'content-type':'application/json',origin:'http://'+u.host},body:big,signal:ac.signal})).status;}
    catch(e){return 'no answer: '+e.name;}
    finally{clearTimeout(timer);}
  };
  assert.equal(await answer('/auth/login'),413,'login');
  assert.equal(await answer('/aikey'),413,'AI key');
  // A small body still works, so the limit did not break normal requests.
  const ok=await fetch(u.origin+'/auth/login',{method:'POST',headers:{'content-type':'application/json',origin:'http://'+u.host},body:JSON.stringify({address:'A'})});
  assert.equal(ok.status,403,'a small body is read and refused as before');
});

// Point 3: pressing Prepare swap without a wallet must not open an order on the server.
test('Prepare swap without a wallet sends nothing to the server',async()=>{
  const s=src();
  const start=s.indexOf("$('usdcgo').onclick"),end=s.indexOf("$('usdcdrop').onclick");
  assert.ok(start>0&&end>start,'the page has the Prepare swap step');
  const body=s.slice(start,end);
  const els={usdcgo:{},usdcmint:{value:'Mint'},usdcusd:{value:'1'},usdcmsg:{textContent:''}};
  const calls=[];
  const post=async(path,body,token)=>{calls.push(path);return {ok:false,json:async()=>({ok:false,why:'no'})};};
  const run=(wallet,lib)=>new Function('post','$','window','wallet','key',body+';return $("usdcgo").onclick;')(post,id=>els[id],{solanaWeb3:lib},wallet,'session-token')();
  await run(null,{});
  assert.deepEqual(calls,[],'no wallet: nothing is prepared');
  assert.match(els.usdcmsg.textContent,/Sign in with a wallet first/);
  await run(null,null);
  assert.deepEqual(calls,[],'no signing library: nothing is prepared');
  // With a wallet and the library, the order is prepared (the server refuses it here, which is enough to show the call was made).
  await run({signTransaction:async()=>{throw Error('user cancelled');}},{});
  assert.deepEqual(calls,['/usdc/start'],'with a wallet the order is prepared first');
});

// Points 1 and 2: the guide and the setup files must match what the desk can do, and name every setting.
test('the guide no longer promises paper only, and render.yaml names the new settings',()=>{
  const plan=readFileSync(new URL('../plan.md',import.meta.url),'utf8');
  const docker=readFileSync(new URL('../Dockerfile',import.meta.url),'utf8');
  const render=readFileSync(new URL('../render.yaml',import.meta.url),'utf8');
  assert.ok(!/never reachable from the web/.test(plan),'plan.md told the owner live was unreachable');
  assert.ok(!/real orders are never armed in hosted mode/.test(docker),'Dockerfile said real is never armed');
  assert.ok(!/\(paper only\)/.test(render),'render.yaml said paper only');
  assert.match(plan,/Real SOL can be switched on from the web only by the owner/);
  for(const key of ['OWNER_WALLET','JUPITER_API_KEY','WALLETCONNECT_PROJECT_ID','TRADING_MODE','PUMPPORTAL_API_KEY','WALLET_ADDRESS'])
    assert.match(render,new RegExp('key: '+key+'\\b'),'render.yaml declares '+key);
  assert.match(render,/key: TRADING_MODE\s+value: "paper"/,'real trading is off by default');
});
