// Sign-in needs the owner's wallet AND the password in DESK_PASSWORD. The password is never saved, shown or told to anyone.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createAuth,b58enc} from '../auth.mjs';
import {desk,report} from '../desk.mjs';
import {book} from '../strategy.mjs';
import {setupView} from '../setup.mjs';

const wallet=()=>{const p=generateKeyPairSync('ed25519');return {address:b58enc(p.publicKey.export({format:'der',type:'spki'}).subarray(-32)),sig:m=>b58enc(sign(null,Buffer.from(m),p.privateKey))};};
const me=wallet(),other=wallet(),PASS='Correct horse 42';
// What the server answers from: the token, and why there is none.
const enter=(auth,body)=>{const why={},token=auth.login(body,why);return {...(token?{token}:{}),...why};};
const go=(auth,password,who=me)=>{const c=auth.challenge();return enter(auth,{address:who.address,nonce:c.nonce,signature:who.sig(c.message),...(password===undefined?{}:{password})});};

test('P1. the right wallet with the right password signs in; one of the two alone does not',()=>{
  const auth=createAuth({owner:me.address,password:PASS});assert.equal(auth.needsPassword,true);
  assert.ok(auth.isSession(go(auth,PASS).token));
  for(const p of [undefined,'','wrong','correct horse 42',PASS+'x',null,7,['Correct horse 42'],{}]){const r=go(createAuth({owner:me.address,password:PASS}),p);assert.equal(r.token,undefined);assert.equal(r.password,'wrong');}
  assert.deepEqual(go(createAuth({owner:me.address,password:PASS}),PASS,other),{});
});
test('P2. a stranger learns nothing about the password: only the owner\'s wallet is told that it was wrong',()=>{
  const auth=createAuth({owner:me.address,password:PASS});
  for(const p of [PASS,'wrong',undefined])assert.deepEqual(go(auth,p,other),{});
  const c=auth.challenge();assert.deepEqual(enter(auth,{address:me.address,nonce:c.nonce,signature:other.sig(c.message),password:PASS}),{});assert.deepEqual(enter(auth,{password:PASS}),{});assert.deepEqual(enter(auth),{});
});
test('P3. spaces and quotes pasted around it do not lock the owner out; a server without a password works as before',()=>{
  for(const raw of [PASS+'\n','  '+PASS,'"'+PASS+'"']){const auth=createAuth({owner:me.address,password:raw});assert.ok(go(auth,PASS).token,raw);assert.ok(go(auth,' '+PASS+' ').token);}
  for(const raw of [undefined,'','   ']){const auth=createAuth({owner:me.address,password:raw});assert.equal(auth.needsPassword,false);assert.ok(go(auth).token);assert.ok(go(auth,'anything').token);const c=auth.challenge();assert.match(auth.login({address:me.address,nonce:c.nonce,signature:me.sig(c.message)}),/^[0-9a-f]{64}$/);}
  const auth=createAuth({owner:me.address,password:'pässwörd-é'});assert.ok(go(auth,'pässwörd-é'.normalize('NFD')).token,'an accent typed on another keyboard is the same letter');
});
test('P4. each guess needs a new signature, and after 5 wrong ones it waits 15 minutes; the right one starts the count again',()=>{
  let t=1e12;const auth=createAuth({owner:me.address,password:PASS,now:()=>t});
  const c=auth.challenge(),body={address:me.address,nonce:c.nonce,signature:me.sig(c.message)};assert.equal(enter(auth,{...body,password:'no'}).password,'wrong');assert.deepEqual(enter(auth,{...body,password:PASS}),{},'a used signature is no second try');
  for(let i=0;i<3;i++)go(auth,'no');assert.ok(go(auth,PASS).token,'the fifth is right');
  for(let i=0;i<5;i++)assert.equal(go(auth,'no').password,'wrong');
  assert.equal(go(auth,PASS).password,'wait');for(let i=0;i<50;i++)go(auth,PASS,other);t+=14*60000;assert.equal(go(auth,PASS).password,'wait');t+=61000;assert.ok(go(auth,PASS).token);
});
test('P5. strangers cannot lock the owner out with wrong passwords',()=>{
  const auth=createAuth({owner:me.address,password:PASS});for(let i=0;i<50;i++)go(auth,'no',other);assert.ok(go(auth,PASS).token);
});
test('P6. a new or changed password ends every older sign-in, also after a restart; the same one keeps them',()=>{
  let file=null;const keep={load:()=>JSON.parse(file),save:o=>{file=JSON.stringify(o);},drop:()=>{file=null;}},server=password=>createAuth({owner:me.address,password,keep});
  file=JSON.stringify({owner:me.address,sessions:[]});
  const a=go(server(undefined)).token;assert.ok(server(undefined).isSession(a));assert.equal(server(PASS).isSession(a),false,'signed in before there was a password');
  const b=go(server(PASS),PASS).token;assert.ok(server(PASS).isSession(b));assert.ok(server(PASS+' \n').isSession(b));assert.equal(server('another one').isSession(b),false);assert.equal(server(PASS).isSession(b),false,'it does not come back');
  const c=go(server(PASS),PASS).token;assert.equal(server(undefined).isSession(c),false,'taken away: sign in again');
  go(server(PASS),PASS);assert.doesNotMatch(file,/Correct|horse/i);
});
const LINK='test-admin-key-0123456789abcdef';
const site=async(t,password)=>{const auth=createAuth({owner:me.address,password}),d=await desk(0,()=>({...report(book(55),[]),running:true,message:'x'}),()=>{},{hosted:true,adminKey:LINK,auth,usdc:{owner:me.address,wc:null,view:()=>null}});t.after(()=>d.server.close());
  const base=new URL(d.url).origin,post=(p,b,h={})=>fetch(base+p,{method:'POST',headers:h,body:b&&JSON.stringify(b)});
  const login=async(pass,who=me)=>{const c=await (await post('/auth/challenge')).json();return post('/auth/login',{address:who.address,nonce:c.nonce,signature:who.sig(c.message),password:pass});};return {post,login};};
test('P7. the server: the page is told that a password is needed, never which; the answers say what was wrong only to the owner',async t=>{
  const s=await site(t,PASS);assert.equal((await (await s.post('/status')).json()).pw,true);
  let r=await s.login('no');assert.equal(r.status,403);assert.deepEqual(await r.json(),{ownerSet:true,password:'wrong'});
  r=await s.login(PASS,other);assert.equal(r.status,403);assert.deepEqual(await r.json(),{ownerSet:true});
  r=await s.login(PASS);assert.equal(r.status,200);const {token}=await r.json(),mine=await (await s.post('/status',null,{authorization:'Bearer '+token})).text();assert.equal(JSON.parse(mine).viewer,'owner');assert.doesNotMatch(mine,/horse/);
  const open=await site(t,undefined);assert.ok(!('pw' in await (await open.post('/status')).json()));
});
test('P8. the Set-up card asks for it, says when it is short, and names no letter of it',()=>{
  const row=pw=>setupView({running:true,ownerSet:true,aiFrom:'server',jup:'ok',botWallet:'unset',tradingLive:false,gate:null,pw}).find(r=>r.id==='password');
  assert.equal(row('unset').now,'todo');assert.match(row('unset').todo,/DESK_PASSWORD/);assert.equal(row('short').now,'todo');assert.match(row('short').say,/short/);assert.equal(row('ok').now,'done');
  const r=readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');assert.match(r,/createAuth\(\{owner:ownerWallet,password:env\.DESK_PASSWORD,/);assert.equal(r.match(/DESK_PASSWORD/g).length,1,'read for the sign-in, nowhere else');assert.match(r,/pw:!auth\.needsPassword\?'unset':auth\.shortPassword\?'short':'ok'/);
  assert.match(readFileSync(new URL('../render.yaml',import.meta.url),'utf8'),/key: DESK_PASSWORD\n\s+sync: false/);
});
test('P15. short is measured on what the server really compares, not on what was typed into the settings',()=>{
  for(const [p,short] of [['Tag------1',true],['--------',true],['\u200e\u200e\u200e\u200e\u200e\u200eab',true],['  dog42  ',true],['Sonne123',false],[PASS,false]])assert.equal(createAuth({owner:me.address,password:p}).shortPassword,short,JSON.stringify(p));
  assert.equal(createAuth({owner:me.address}).shortPassword,false);
});
test('P9. a tap without a password is no try, and a clock that is set back does not make the wait longer',()=>{
  let t=1e12;const auth=createAuth({owner:me.address,password:PASS,now:()=>t});for(let i=0;i<20;i++)for(const p of ['',undefined,'  '])assert.equal(go(auth,p).password,'wrong');assert.ok(go(auth,PASS).token);
  for(let i=0;i<5;i++)go(auth,'no');assert.equal(go(auth,PASS).password,'wait');t-=6*36e5;assert.ok(go(auth,PASS).token,'the wait was 15 minutes, not 6 hours');
});
test('P10. a very long made-up signature with the owner\'s public address costs the server nothing',()=>{
  const auth=createAuth({owner:me.address,password:PASS}),long='5'.repeat(19700),t0=performance.now();for(let i=0;i<50;i++){const c=auth.challenge();assert.equal(auth.login({address:me.address,nonce:c.nonce,signature:long,password:'x'}),null);}
  assert.ok(performance.now()-t0<150,'50 of them took '+Math.round(performance.now()-t0)+' ms');for(const signature of [7,null,['5'.repeat(88)],{length:3}])assert.equal(auth.login({address:me.address,nonce:auth.challenge().nonce,signature}),null);
});
test('P11. what a phone changes while typing is the same password: curly quotes, long dashes, invisible marks',()=>{
  for(const [saved,typed] of [['Bob\u2019s dog 42',"Bob's dog 42"],['red \u2014 blue 42','red -- blue 42'],['red \u2013 blue 42','red - blue 42'],['say \u201chi\u201d 1234','say "hi" 1234'],['Sonne12345\u200e','Sonne12345'],['\u202aSonne12345\u202c','Sonne12345'],['Son\u00adne12345','Sonne12345']])
    for(const [a,b] of [[saved,typed],[typed,saved]])assert.ok(go(createAuth({owner:me.address,password:a}),b).token,JSON.stringify([a,b]));
  assert.equal(createAuth({owner:me.address,password:'\u200e \u200b'}).needsPassword,false,'only invisible marks is no password');for(const p of ['Bobs dog 42','Bob"s dog 42'])assert.equal(go(createAuth({owner:me.address,password:"Bob's dog 42"}),p).password,'wrong');
});
test('P13. German quotes and a password that begins or ends with a quote are the same on both sides',()=>{
  for(const [a,b] of [['\u201eSonne 12345\u201c','Sonne 12345'],['\u201eSonne 12345\u201c','"Sonne 12345"'],['\u201aSonne 12345\u2018',"'Sonne 12345'"],['Tag \u201eeins\u201c 42','Tag "eins" 42']])
    for(const [x,y] of [[a,b],[b,a]])assert.ok(go(createAuth({owner:me.address,password:x}),y).token,JSON.stringify([x,y]));
});
test('P14. a good sign-in ends the old wait for good, also when the clock was set back and goes on again',()=>{
  let t=1e12;const auth=createAuth({owner:me.address,password:PASS,now:()=>t});for(let i=0;i<5;i++)go(auth,'no');assert.equal(go(auth,PASS).password,'wait');
  t-=6*36e5;assert.ok(go(auth,PASS).token);t+=6*36e5;assert.ok(go(auth,PASS).token,'the wait was over with the good sign-in');
});
test('P12. the page asks for the password on every way in: the plain address, the private link and the desk at home; the link does not learn whether it is short',async t=>{
  const s=await site(t,PASS);assert.equal((await (await s.post('/status',null,{authorization:'Bearer '+LINK})).json()).pw,true);
  const none=await site(t,undefined);assert.ok(!('pw' in await (await none.post('/status',null,{authorization:'Bearer '+LINK})).json()));
  const auth=createAuth({owner:me.address,password:'dog42'}),snap=()=>({...report(book(55),[]),running:true,message:'x',setup:setupView({running:true,ownerSet:true,aiFrom:'server',jup:'ok',botWallet:'unset',tradingLive:false,gate:null,pw:'short'})});
  const home=await desk(0,snap,()=>{},{auth}),away=await desk(0,snap,()=>{},{hosted:true,adminKey:LINK,auth,usdc:{owner:me.address,wc:null,view:()=>null}});t.after(()=>{home.server.close();away.server.close();});
  const at=async(d,key)=>{const o=new URL(d.url).origin,r=await fetch(o+'/status',{method:'POST',headers:{authorization:'Bearer '+key,origin:o}});assert.equal(r.status,200);return r.json();};assert.equal((await at(home,new URL(home.url).hash.slice(1))).pw,true);
  const link=await at(away,LINK);assert.ok(link.setup.length>3);assert.ok(!link.setup.some(r=>['password','real'].includes(r.id)));assert.doesNotMatch(JSON.stringify(link),/It works, but it is short/);
});
