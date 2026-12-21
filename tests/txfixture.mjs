// Builds a transaction in the real Solana layout for the tests: signature slots (zeros), a version-0 message with
// accounts, one blockhash and instructions, then an empty lookup-table list. Made-up keys only.
import {b58dec} from '../auth.mjs';
import {PROGRAMS} from '../txcheck.mjs';

const cu=n=>Buffer.from([n]); // every count in the tests is under 128
export const prog=name=>Buffer.from(b58dec(PROGRAMS[name]));
// ixs: [{prog:Buffer(32), accts:[index], data:Buffer}]. signers: how many signature slots (the payer is first).
// A program is an account like any other, so every program an instruction names is added to the account list.
export function buildTx(payer,{signers=1,ixs,extra=[]}={}){
  const jup=prog('jupiter');
  const list=ixs??[{prog:jup,accts:[0],data:Buffer.from([1,2,3])}];
  const keys=[payer,...Array.from({length:signers-1},(_,i)=>Buffer.alloc(32,100+i)),...extra];
  for(const x of list)if(!keys.some(k=>k.equals(x.prog)))keys.push(x.prog);
  const idx=buf=>{const n=keys.findIndex(k=>k.equals(buf));if(n<0)throw Error('program missing');return n;};
  const ixBytes=list.map(x=>Buffer.concat([cu(idx(x.prog)),cu(x.accts.length),Buffer.from(x.accts),cu(x.data.length),x.data]));
  const msg=Buffer.concat([Buffer.from([0x80,signers,0,1]),cu(keys.length),...keys,Buffer.alloc(32,5),cu(list.length),...ixBytes,cu(0)]);
  return Buffer.concat([cu(signers),Buffer.alloc(64*signers),msg]);
}
