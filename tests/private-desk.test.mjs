import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createAuth,b58enc} from '../auth.mjs';
import {desk} from '../desk.mjs';

const admin='local-test-link-not-for-deployment';
const paper={cash:55,journal:[{side:'buy'}],picks:{mint:'paper-coin'},roles:[{said:'paper decision'}]};
const real={bot:{funds:{usdc:12.5}},botWallet:[12.5],botBooks:'real bot trades',balanceSol:0.25,portfolio:{receipts:['real receipt']}};
const usdc={log:['wallet receipt']};

async function open(t,{owner,mode='paper'}={}){
  const d=await desk(0,()=>({...paper,...real,mode}),()=>{}, {
    hosted:true,adminKey:admin,auth:createAuth({owner}),
    portfolio:(_range,wallet)=>({points:[{total:55}],trades:paper.journal,...(wallet?{bot:{now:12.5}}:{})}),
    usdc:{view:()=>usdc}
  });
  t.after(()=>d.server.close());
  const req=(path,method='GET',token,body)=>fetch(new URL(path,d.url),{
    method,headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},body:body&&JSON.stringify(body)
  });
  return {req,status:token=>req('/status','POST',token),history:token=>req('/portfolio?range=1d','GET',token)};
}

test('hosted Desk: visitors and invalid keys get no status data or history; health stays public',async t=>{
  const {req,status,history}=await open(t);
  assert.equal(await (await req('/health')).text(),'ok');
  for(const token of [undefined,'invalid-private-link-test-value']){
    const response=await status(token);
    assert.deepEqual(await response.json(),{viewer:'public'});
    const values=await history(token);
    assert.equal(values.status,403);
    assert.equal(await values.text(),'');
  }
});

test('hosted Desk: the private link works without an owner wallet and exposes only paper data',async t=>{
  const {status,history}=await open(t);
  const s=await (await status(admin)).json();
  assert.equal(s.viewer,'owner');
  for(const [name,value] of Object.entries(paper))assert.deepEqual(s[name],value);
  for(const name of [...Object.keys(real),'usdc'])assert.equal(s[name],null,name);
  assert.deepEqual(await (await history(admin)).json(),{points:[{total:55}],trades:paper.journal});
});

test('hosted Desk: signed owner wallet receives paper and wallet-only fields without the private link',async t=>{
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  const address=b58enc(publicKey.export({format:'der',type:'spki'}).subarray(-32));
  const {req,status,history}=await open(t,{owner:address});
  const {nonce,message}=await (await req('/auth/challenge','POST')).json();
  const signature=b58enc(sign(null,Buffer.from(message),privateKey));
  const login=await req('/auth/login','POST',null,{address,nonce,signature});
  assert.equal(login.status,200);
  const {token}=await login.json();
  const s=await (await status(token)).json();
  assert.equal(s.viewer,'owner');
  for(const [name,value] of Object.entries({...paper,...real,usdc}))assert.deepEqual(s[name],value);
  assert.deepEqual(await (await history(token)).json(),{points:[{total:55}],trades:paper.journal,bot:{now:12.5}});
});

test('hosted Desk: private link never receives a real-mode status snapshot',async t=>{
  const {status}=await open(t,{mode:'live'});
  assert.deepEqual(await (await status(admin)).json(),{viewer:'public'});
});
