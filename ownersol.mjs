// How much SOL the owner's own wallet holds, for the signed-in owner only. It reads the public chain by the public address: no key, no
// signature, no order. It is asked only while the owner looks at the desk, at most once a minute, and never holds the desk up.
import {rpc} from './wallet.mjs';
const EVERY=60000,OLD=600000; // a number older than 10 minutes is not shown
export function ownerSol(address,{api=fetch,now=Date.now}={}){
  let sol=null,read=0,asked=-Infinity;
  return ()=>{
    if(address&&now()-asked>=EVERY){
      asked=now();
      rpc('getBalance',[address,{commitment:'finalized'}],api).then(r=>{if(Number.isSafeInteger(r?.value)&&r.value>=0){sol=r.value/1e9;read=now();}}).catch(()=>{});
    }
    return sol!==null&&now()-read<OLD?sol:null;
  };
}
