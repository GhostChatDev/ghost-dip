// Paper entry checks use only observed feed data; a pass is not a safety guarantee.
export const SAFE=Object.freeze({buyers30:8,topShare:0.35});

export function safety(coin){
  if(coin?.verdict!==undefined)return {ok:coin.verdict===null,why:coin.verdict}; // a bigger coin: market.mjs has its own checks
  const why=coin?.creatorSold===true||coin?.moved===true?'creator sold'
    :coin?.creatorSold!==false?'creator unknown'
      :!Number.isFinite(coin.topShare)||coin.topShare<=0||coin.topShare>1?'buyer share unknown'
        :coin.topShare>SAFE.topShare?'one wallet holds the buying'
          :!Number.isInteger(coin.buyers30)||coin.buyers30<SAFE.buyers30?'too few different buyers'
            :null;
  return {ok:why===null,why};
}
