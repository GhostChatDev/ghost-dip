// Owner sign-in with a Solana wallet. The wallet signs a one-time message; the server checks the ed25519 signature.
// No private key ever reaches the server. Only the wallet in OWNER_WALLET (a public address) can sign in.
// A session token lives in memory for 12 hours. Nothing here is written to disk.
import {createPublicKey,verify,randomBytes} from 'node:crypto';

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
const SPKI=Buffer.from('302a300506032b6570032100','hex'); // ed25519 public key wrapper
export const message=nonce=>'Ghost Dip sign-in\nnonce: '+nonce;

export function createAuth({owner,now=Date.now,challengeMs=300000,sessionMs=12*3600000}={}){
  const nonces=new Map(),sessions=new Map();
  const prune=()=>{const t=now();for(const [k,v] of nonces)if(v<t)nonces.delete(k);for(const [k,v] of sessions)if(v<t)sessions.delete(k);};
  return {
    challenge(){
      prune();
      if(nonces.size>=50)nonces.delete(nonces.keys().next().value);
      const nonce=randomBytes(16).toString('hex');
      nonces.set(nonce,now()+challengeMs);
      return {nonce,message:message(nonce)};
    },
    // Returns a session token, or null. A nonce works once, even when the signature is wrong.
    login({address,nonce,signature}={}){
      prune();
      if(!owner||address!==owner||!nonces.has(nonce))return null;
      nonces.delete(nonce);
      const pk=b58dec(address),sig=b58dec(signature);
      if(!pk||pk.length!==32||!sig||sig.length!==64)return null;
      let ok=false;
      try{ok=verify(null,Buffer.from(message(nonce)),createPublicKey({key:Buffer.concat([SPKI,pk]),format:'der',type:'spki'}),sig);}catch{ok=false;}
      if(!ok)return null;
      const token=randomBytes(32).toString('hex');
      sessions.set(token,now()+sessionMs);
      return token;
    },
    isSession(token){prune();return typeof token==='string'&&token.length>0&&sessions.has(token);}
  };
}
