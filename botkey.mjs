// The bot wallet's key and the signing of a Jupiter swap. SERVER ONLY. Uses Node's own crypto: no packages.
// The secret is a Solana keypair in base58 (64 bytes: 32-byte seed, then its 32-byte public key), set as BOT_WALLET_SECRET
// in the server settings. It is never saved to disk, never logged and never sent to the page. Use a separate wallet that
// holds only money you can afford to lose.
import {createPrivateKey,createPublicKey,sign} from 'node:crypto';
import {b58dec,b58enc} from './auth.mjs';
import {checkMessage} from './txcheck.mjs';

const PKCS8=Buffer.from('302e020100300506032b657004220420','hex'); // ed25519 private key wrapper
// Returns {address, priv} or null when the secret is not a valid keypair (wrong length, or the public half does not match the seed).
export function loadBotKey(secret){
  const raw=b58dec(typeof secret==='string'?secret.trim():'');
  if(!raw||raw.length!==64)return null;
  try{
    const priv=createPrivateKey({key:Buffer.concat([PKCS8,raw.subarray(0,32)]),format:'der',type:'pkcs8'});
    const pub=createPublicKey(priv).export({format:'der',type:'spki'}).subarray(-32);
    if(!pub.equals(raw.subarray(32)))return null;
    return {address:b58enc(pub),priv};
  }catch{return null;}
}
// A "compact-u16" number: 1 to 3 bytes, 7 bits each, the high bit says "more follows".
function cu16(buf,i){
  let n=0,shift=0;
  for(let k=0;k<3;k++){
    const b=buf[i+k];
    if(b===undefined)return null;
    n|=(b&0x7f)<<shift;
    if(!(b&0x80))return {n,len:k+1};
    shift+=7;
  }
  return null;
}
// Signs the transaction Jupiter prepared. It refuses unless the bot wallet is the first account (the fee payer and taker),
// so it can never sign something that moves another wallet's money. Slot 0 is ours; any other signer (a market maker)
// signs at Jupiter's execute step. Returns the signed transaction (base64) and its signature (the transaction id).
export function signTransaction(b64,key){
  if(!key?.priv||typeof b64!=='string'||!/^[A-Za-z0-9+/=]+$/.test(b64))throw Error('bad transaction');
  const tx=Buffer.from(b64,'base64');
  const c=cu16(tx,0);
  if(!c||c.n<1||c.n>4||tx.length<c.len+c.n*64+4)throw Error('bad transaction');
  const msg=tx.subarray(c.len+c.n*64);
  const at=msg[0]&0x80?1:0; // a versioned message starts with a version byte
  if(msg[at]!==c.n)throw Error('signature count does not match');
  const a=cu16(msg,at+3); // after the 3-byte header: how many accounts
  if(!a||a.n<1)throw Error('bad transaction');
  const first=msg.subarray(at+3+a.len,at+3+a.len+32);
  if(first.length!==32||b58enc(first)!==key.address)throw Error('the bot wallet is not the fee payer: not signed');
  // The bytes are judged, not Jupiter's JSON: every instruction must be a known program and no money may be sent anywhere else.
  const bad=checkMessage(msg,key.address);
  if(bad)throw Error(bad);
  const sig=sign(null,msg,key.priv);
  const out=Buffer.from(tx);
  sig.copy(out,c.len);
  return {signed:out.toString('base64'),signature:b58enc(sig)};
}
