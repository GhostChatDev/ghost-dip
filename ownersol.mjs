// How much SOL the owner's own wallet holds, for the signed-in owner only. It reads the public chain by the public address: no key, no
// signature, no order. It is asked only while the owner looks at the desk, at most every 15 seconds, and never holds the desk up.
import {rpc} from './wallet.mjs';
const EVERY=15000,OLD=600000; // a number older than 10 minutes is not shown
export function ownerSol(address,{api=fetch,now=Date.now}={}){
  let sol=null,read=0,asked=-Infinity,failed=false;
  const balance=()=>{ // a number; null while the first answer is on its way; false when the chain gave none
    if(address&&now()-asked>=EVERY){
      asked=now();
      rpc('getBalance',[address,{commitment:'confirmed'}],api).then(r=>{if(!Number.isSafeInteger(r?.value)||r.value<0)throw Error('no balance');sol=r.value/1e9;read=now();failed=false;}).catch(()=>{failed=true;});
    }
    return sol!==null&&now()-read<OLD?sol:failed?false:null;
  };
  balance.at=()=>read||null; // when that number was read
  return balance;
}
