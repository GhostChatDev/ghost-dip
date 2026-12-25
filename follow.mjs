// What the wallets the owner follows buy, read from the Solana chain (public, free, no key). For the practice accounts with the bigger coins
// (market.mjs). Paper only: it reads, it never sends anything. The wallets are the ones on the "Smart wallets" card, switch on or off.
import {address} from './strategy.mjs';
const SOL='So11111111111111111111111111111111111111112',MONEY=[SOL,'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v','Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'];
export const KEEP_MS=600000;
const GAP_MS=1500,LATE_MS=300000,REST_MS=30000;
// The coins this wallet bought in one transaction: it has more of the coin and less SOL or dollars. A gift costs nothing. Somebody else may pay the fee.
export function boughtIn(tx,wallet){
  const m=tx?.meta;if(!m||m.err)return [];
  const keys=(tx.transaction?.message?.accountKeys??[]).map(k=>typeof k==='string'?k:k?.pubkey),i=keys.indexOf(wallet);
  const sum=(l,mint)=>(l??[]).filter(t=>t.owner===wallet&&t.mint===mint).reduce((n,t)=>n+(Number(t.uiTokenAmount?.uiAmount)||0),0),more=mint=>sum(m.postTokenBalances,mint)-sum(m.preTokenBalances,mint);
  const sol=i>=0?(m.preBalances?.[i]-m.postBalances?.[i])/1e9:0,paid=sol>.01||more(SOL)<-.01||MONEY.slice(1).some(x=>more(x)<-1);
  return paid?[...new Set((m.postTokenBalances??[]).filter(t=>t.owner===wallet).map(t=>t.mint))].filter(x=>address(x)&&!MONEY.includes(x)&&more(x)>0):[];
}
// list() = [{address}], rpc(method,params) = one question to a Solana server.
export function createFollow({list,rpc}){
  const seen=new Set(),todo=[],buys=new Map();let next=-Infinity,turn=0,busy=false,read=true;
  const add=job=>{todo.push(job);todo.sort((a,b)=>b.at-a.at);if(todo.length>60)todo.pop();};
  const live=m=>[...(buys.get(m)??[])].filter(([w,at])=>Date.now()-at<=KEEP_MS&&list().some(x=>x.address===w)).length;
  return {
    count:live,coins:()=>[...buys.keys()].filter(live),
    // One question at a time, at most one every 1.5 seconds. A no rests it for 30 seconds.
    async round(){
      const t=Date.now(),l=list();if(busy||t<next||!l.length)return;
      busy=true;next=t+GAP_MS;
      try{
        // Wallets and buys take turns, the newest buy first. A buy that is over 5 minutes old is not read any more.
        while(todo.length&&t-todo.at(-1).at>LATE_MS)todo.pop();
        const job=(read=!read)?todo.shift():null;
        if(job){
          let tx=null;try{tx=await rpc('getTransaction',[job.sig,{encoding:'jsonParsed',commitment:'confirmed',maxSupportedTransactionVersion:1}]);}finally{if(!tx&&(job.tries=(job.tries??0)+1)<5)add(job);}
          for(const m of boughtIn(tx,job.wallet)){if(!buys.has(m))buys.set(m,new Map());buys.get(m).set(job.wallet,Math.max(job.at,buys.get(m).get(job.wallet)??0));}
          for(const m of [...buys.keys()])if(!live(m))buys.delete(m);
        }else{
          const wallet=l[turn++%l.length].address;
          for(const x of await rpc('getSignaturesForAddress',[wallet,{limit:25,commitment:'confirmed'}])??[]){
            const at=x.blockTime*1000;if(x.err||!(t-at<=LATE_MS)||seen.has(wallet+x.signature))continue;
            seen.add(wallet+x.signature);add({sig:x.signature,wallet,at});
          }
          while(seen.size>4000)seen.delete(seen.values().next().value);
        }
      }catch{next=Date.now()+REST_MS;}finally{busy=false;}
    }
  };
}
