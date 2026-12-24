// Owner sign-in with a Solana wallet. The wallet signs a one-time message; the server checks the ed25519 signature.
// No private key ever reaches the server. Only the wallet in OWNER_WALLET (a public address) can sign in.
// A session lasts 12 hours unless the caller asks for more (the worker: 30 days after the last visit). The token itself is kept nowhere:
// memory and the optional store (keep) hold only its SHA-256, which cannot be used to sign in.
import {createPublicKey,verify,randomBytes,createHmac,createHash,timingSafeEqual} from 'node:crypto';

const A='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function b58dec(s){
  if(typeof s!=='string'||!s)return null;
  let n=0n,z=0;
  for(const c of s){const i=A.indexOf(c);if(i<0)return null;n=n*58n+BigInt(i);}
  for(const c of s){if(c==='1')z++;else break;}
  let hex=n.toString(16);if(hex.length%2)hex='0'+hex;
  return Buffer.concat([Buffer.alloc(z),n===0n?Buffer.alloc(0):Buffer.from(hex,'hex')]);
}
export function b58enc(buf){
  let n=BigInt('0x'+(buf.toString('hex')||'0')),s='';
  while(n>0n){s=A[Number(n%58n)]+s;n/=58n;}
  for(const x of buf){if(x===0)s='1'+s;else break;}
  return s;
}
// OWNER_WALLET as typed into a settings page: spaces, line ends, quote marks and invisible characters around it are copy slips.
// Only the two ends are cleaned. Anything else that is wrong stays as it is, and is refused as an address.
export const ownerAddress=v=>String(v??'').replace(/^[\s"'`\u2018\u2019\u201c\u201d\u200b-\u200d\u2060]+|[\s"'`\u2018\u2019\u201c\u201d\u200b-\u200d\u2060]+$/g,'');
// What is wrong with the cleaned address, for the owner's eyes: null when it is usable. The value itself is never in the text.
export function ownerProblem(a){
  if(b58dec(a)?.length===32)return null;
  if(!a)return 'OWNER_WALLET is empty or not saved on this server.';
  // A secret goes first: it must be called one, also with a name in front of it.
  const v=a.replace(/^\w+\s*=\s*(?=.)/,'');
  if(v.length>60||v.split(/\s+/).length>=8||/^0x[0-9a-f]{64}$/i.test(v)||/^[\w+/-]{43}=$/.test(v))
    return 'OWNER_WALLET holds '+v.length+' characters, and they are no address. If this is a private key or a recovery phrase, delete it from the server now and move your money to a new wallet.';
  if(/^0x/i.test(a))return 'OWNER_WALLET holds an Ethereum address (it starts with 0x). It needs your Solana address.';
  if(a.includes('='))return 'OWNER_WALLET has other text in it. Put in only the address, without a name or = before it.';
  if(/\.\.|\u2026/.test(a))return 'OWNER_WALLET holds a shortened address (with dots). Use the copy button in your wallet app to get all of it.';
  return 'OWNER_WALLET holds '+a.length+' characters that are no complete Solana address. It needs 32 to 44 letters and numbers and nothing else: copy it again in your wallet app.';
}
const SPKI=Buffer.from('302a300506032b6570032100','hex'); // ed25519 public key wrapper
export const message=nonce=>'Ghost Dip sign-in\nnonce: '+nonce;

export function createAuth({owner,now=Date.now,challengeMs=300000,sessionMs=12*3600000,renew=false,keep=null}={}){
  const hash=t=>createHash('sha256').update(t).digest('hex'),MOST=20; // MOST sign-ins at once: the oldest goes first
  // A challenge is stateless: "<expiry>.<random>.<hmac>". The server keeps nothing for it, so a flood of /auth/challenge
  // requests cannot push the owner's pending challenge out. Only a challenge used for a good login is remembered (replay guard).
  const secret=randomBytes(32),used=new Map(),sessions=new Map();
  // Sign-ins from before a restart, for the same owner wallet only. A missing or damaged file means none.
  const store=()=>{try{keep?.save({owner,sessions:[...sessions]});}catch{console.error('Sign-ins could not be saved: a new one ends at the next restart.');}};
  // Ends every stored sign-in. On a full disk nothing can be written, but the file can still be deleted. false = neither worked.
  const wipe=()=>{for(const how of [()=>keep?.save({owner,sessions:[]}),()=>keep.drop()])try{how();return true;}catch{}return false;};
  try{
    const o=keep?.load();
    if(o&&o.owner!==owner)wipe(); // another owner wallet now: the old sign-ins do not come back if it is changed back
    else if(o&&owner&&Array.isArray(o.sessions))for(const x of o.sessions.slice(-MOST))
      if(Array.isArray(x)&&/^[0-9a-f]{64}$/.test(x[0])&&Number.isSafeInteger(x[1])&&x[1]<=now()+sessionMs)sessions.set(x[0],x[1]);
  }catch{}
  const mac=body=>createHmac('sha256',secret).update(body).digest('hex').slice(0,32);
  const prune=()=>{const t=now();for(const [k,v] of used)if(v<t)used.delete(k);for(const [k,v] of sessions)if(v<t)sessions.delete(k);};
  const fresh=nonce=>{
    if(typeof nonce!=='string')return false;
    const [exp,rnd,sig]=nonce.split('.');
    if(!exp||!rnd||!sig||!/^\d+$/.test(exp)||Number(exp)<now())return false;
    const want=mac(exp+'.'+rnd);
    // Letters outside plain hex take more bytes than they count as characters, and timingSafeEqual throws on unequal bytes.
    return /^[0-9a-f]{32}$/.test(sig)&&timingSafeEqual(Buffer.from(sig),Buffer.from(want))&&!used.has(nonce);
  };
  return {
    hasOwner:b58dec(owner)?.length===32, // a real address, with no space or other text around it
    challenge(){
      const exp=String(now()+challengeMs),rnd=randomBytes(12).toString('hex');
      const nonce=exp+'.'+rnd+'.'+mac(exp+'.'+rnd);
      return {nonce,message:message(nonce)};
    },
    // Returns a session token, or null. A good login uses its nonce up; a nonce can never be used twice.
    login({address,nonce,signature}={}){
      prune();
      if(!owner||address!==owner||!fresh(nonce))return null;
      const pk=b58dec(address),sig=b58dec(signature);
      if(!pk||pk.length!==32||!sig||sig.length!==64)return null;
      let ok=false;
      try{ok=verify(null,Buffer.from(message(nonce)),createPublicKey({key:Buffer.concat([SPKI,pk]),format:'der',type:'spki'}),sig);}catch{ok=false;}
      if(!ok)return null;
      used.set(nonce,Number(nonce.split('.')[0]));
      const token=randomBytes(32).toString('hex');
      sessions.set(hash(token),now()+sessionMs);
      while(sessions.size>MOST)sessions.delete(sessions.keys().next().value);
      store();
      return token;
    },
    isSession(token){
      prune();
      if(typeof token!=='string'||!token.length)return false;
      const h=hash(token),end=sessions.get(h);
      if(end===undefined)return false;
      if(renew&&end<now()+sessionMs-864e5){sessions.delete(h);sessions.set(h,now()+sessionMs);store();} // a visit starts the time again, stored at most once a day
      return true;
    },
    logout(){if(!wipe())return false;sessions.clear();return true;} // every device: a lost phone is signed out too
  };
}
