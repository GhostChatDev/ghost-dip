// Owner sign-in with a Solana wallet. The wallet signs a one-time message; the server checks the ed25519 signature.
// No private key ever reaches the server. Only the wallet in OWNER_WALLET (a public address) can sign in.
// With a password set (DESK_PASSWORD) that wallet needs the password too.
// A session lasts 12 hours unless the caller asks for more (the worker: 30 days after the last visit). The token itself is kept nowhere:
// memory and the optional store (keep) hold only its SHA-256, which cannot be used to sign in.
import {createPublicKey,verify,randomBytes,createHmac,createHash,scryptSync,timingSafeEqual} from 'node:crypto';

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
export const ownerAddress=v=>String(v??'').replace(/^[\s"'`\u2018-\u201f\u200b-\u200d\u2060]+|[\s"'`\u2018-\u201f\u200b-\u200d\u2060]+$/g,'');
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

const TRIES=5,REST_MS=15*60000; // wrong passwords in a row, then the wait
export function createAuth({owner,password=null,now=Date.now,challengeMs=300000,sessionMs=12*3600000,renew=false,keep=null}={}){
  const hash=t=>createHash('sha256').update(t).digest('hex'),MOST=20; // MOST sign-ins at once: the oldest goes first
  // A challenge is stateless: "<expiry>.<random>.<hmac>". The server keeps nothing for it, so a flood of /auth/challenge
  // requests cannot push the owner's pending challenge out. Only a challenge used for a good login is remembered (replay guard).
  const secret=randomBytes(32),used=new Map(),sessions=new Map();
  // The password is cleaned the same way on both sides, so a space pasted into the settings locks nobody out. Only a slow hash of it is
  // kept, in memory and beside the stored sign-ins: a new password ends all older sign-ins.
  // What a phone changes while typing (curly quotes, long dashes) or a copy brings along (invisible marks) is the same password.
  const plain=p=>ownerAddress((typeof p==='string'?p.slice(0,200):'').normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g,'')).replace(/[\u2018-\u201b]/g,"'").replace(/[\u201c-\u201f]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/-+/g,'-');
  const slow=p=>scryptSync(plain(p),'ghost-dip-desk',32),needs=!!plain(password);
  const right=needs?slow(password):null,pw=right?right.toString('hex'):null;let wrong=0,rest=0;
  // Sign-ins from before a restart, for the same owner wallet only. A missing or damaged file means none.
  const store=()=>{try{keep?.save({owner,pw,sessions:[...sessions]});}catch{console.error('Sign-ins could not be saved: a new one ends at the next restart.');}};
  // Ends every stored sign-in. On a full disk nothing can be written, but the file can still be deleted. false = neither worked.
  const wipe=()=>{for(const how of [()=>keep?.save({owner,pw,sessions:[]}),()=>keep.drop()])try{how();return true;}catch{}return false;};
  try{
    const o=keep?.load();
    if(o&&(o.owner!==owner||(o.pw??null)!==pw))wipe(); // another owner wallet or password now: the old sign-ins do not come back if it is changed back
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
    needsPassword:needs,shortPassword:needs&&plain(password).length<8, // the length of what is compared, so ten dashes count as one
    // Returns a session token, or null. A signature that was good uses its nonce up; a nonce can never be used twice. The password is looked
    // at only after the owner's own signature, and only then why.password says 'wrong' or 'wait': a stranger learns nothing about it, and
    // cannot use up the owner's tries.
    login({address,nonce,signature,password:typed}={},why={}){
      prune();
      if(!owner||address!==owner||typeof signature!=='string'||signature.length>90||!fresh(nonce))return null; // a real one has 88 letters at most: reading a very long one takes time
      const pk=b58dec(address),sig=b58dec(signature);
      if(!pk||pk.length!==32||!sig||sig.length!==64)return null;
      let ok=false;
      try{ok=verify(null,Buffer.from(message(nonce)),createPublicKey({key:Buffer.concat([SPKI,pk]),format:'der',type:'spki'}),sig);}catch{ok=false;}
      if(!ok)return null;
      used.set(nonce,Number(nonce.split('.')[0]));
      if(needs){
        if(now()<rest&&rest-now()<=REST_MS){why.password='wait';return null;} // a clock that was set back must not make the wait longer
        if(!timingSafeEqual(slow(typed),right)){if(plain(typed)&&++wrong>=TRIES){wrong=0;rest=now()+REST_MS;}why.password='wrong';return null;}
        wrong=0;rest=0;
      }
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
