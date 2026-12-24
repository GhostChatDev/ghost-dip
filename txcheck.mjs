// Reads the bytes of a Solana transaction BEFORE the bot wallet signs it. Pure code, no network. SERVER ONLY.
// The JSON Jupiter sends can say one thing while the transaction bytes do another, so the bytes are what is judged.
// Rules: every instruction must be from a known program; only a few harmless instructions of the system, token and
// associated-token programs are allowed (no transfer, approve, authority change or account assign); closing a token account
// must pay its rent back to the bot wallet; a program must be a static account (not one hidden in a lookup table).
// The swap router (Jupiter) is trusted as a program: what it does inside cannot be read here. The bot's small limits
// (1 USDC a trade, 5 USDC a day) and the chain receipt are the second line of defence. Unknown program: refused.
import {b58enc} from './auth.mjs';

export const PROGRAMS={
  system:'11111111111111111111111111111111',
  token:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  token22:'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
  ata:'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
  budget:'ComputeBudget111111111111111111111111111111',
  memo:'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
  jupiter:'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4'
};
const KNOWN=new Set(Object.values(PROGRAMS));
const TOKEN_OK=new Set([1,9,16,17,18]); // InitializeAccount(1,2,3), CloseAccount, SyncNative
const MAX_SOL=6_000_000; // lamports that may leave the wallet in one transaction (0.006 SOL: the rent of one wrapped-SOL account)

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
// msg = the message bytes (after the signatures). Returns '' when every instruction is allowed, else the reason.
export function checkMessage(msg,botAddress){
  try{
    let i=msg[0]&0x80?1:0;
    if(msg[0]&0x80&&(msg[0]&0x7f)!==0)return 'unknown transaction version';
    i+=3; // header
    const k=cu16(msg,i);if(!k||k.n<1||k.n>64)return 'bad account list';
    i+=k.len;
    const keys=[];let sol=0n,units=1_400_000n,price=0n; // units, price: the network's priority fee (the highest limit when none is given)
    for(let n=0;n<k.n;n++){const key=msg.subarray(i,i+32);if(key.length!==32)return 'bad account list';keys.push(b58enc(key));i+=32;}
    i+=32; // recent blockhash
    const c=cu16(msg,i);if(!c||c.n<1||c.n>20)return 'bad instruction list';
    i+=c.len;
    for(let n=0;n<c.n;n++){
      const pi=msg[i++];
      if(pi===undefined||pi>=keys.length)return 'a program is not a static account';
      const ac=cu16(msg,i);if(!ac)return 'bad instruction';i+=ac.len;
      const accts=[...msg.subarray(i,i+ac.n)];if(accts.length!==ac.n)return 'bad instruction';i+=ac.n;
      const dl=cu16(msg,i);if(!dl)return 'bad instruction';i+=dl.len;
      const data=msg.subarray(i,i+dl.n);if(data.length!==dl.n)return 'bad instruction';i+=dl.n;
      const prog=keys[pi];
      if(!KNOWN.has(prog))return 'unknown program '+prog.slice(0,8)+'…: not signed';
      if(prog===PROGRAMS.system){
        // Only CreateAccount (0) and a small transfer (2, wrapping SOL for a pool) may appear, and all lamports together stay
        // under MAX_SOL. Transfer, Assign, Allocate and anything bigger could empty the wallet: refused.
        const type=data.length>=12?data.readUInt32LE(0):-1;
        if(type!==0&&type!==2)return 'system instruction not allowed';
        sol+=data.readBigUInt64LE(4);
        if(sol>BigInt(MAX_SOL))return 'too much SOL leaves the wallet: not signed';
      }else if(prog===PROGRAMS.budget){
        if(data[0]===2)units=BigInt(data.readUInt32LE(1));
        if(data[0]===3)price=data.readBigUInt64LE(1); // millionths of a lamport for one unit
      }else if(prog===PROGRAMS.token||prog===PROGRAMS.token22){
        if(!data.length||!TOKEN_OK.has(data[0]))return 'token instruction not allowed (transfer, approve or authority change)';
        if(data[0]===9&&keys[accts[1]]!==botAddress)return 'a token account would be closed to another wallet';
      }else if(prog===PROGRAMS.ata){
        if(data.length>1||(data.length===1&&data[0]>1))return 'associated-token instruction not allowed';
      }
    }
    if(units*price/1_000_000n>BigInt(MAX_SOL))return 'the network fee is too high: not signed';
    if(msg[0]&0x80){ // version 0: lookup tables follow; only the account lists inside them are read, never trusted as programs
      const t=cu16(msg,i);if(!t)return 'bad lookup tables';
      i+=t.len;
      for(let n=0;n<t.n;n++){
        i+=32;const w=cu16(msg,i);if(!w)return 'bad lookup tables';i+=w.len+w.n;
        const r=cu16(msg,i);if(!r)return 'bad lookup tables';i+=r.len+r.n;
      }
    }
    if(i!==msg.length)return 'extra bytes after the transaction';
    return '';
  }catch{return 'unreadable transaction';}
}
