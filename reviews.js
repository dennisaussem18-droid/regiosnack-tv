(function(root,factory){
  const api=factory();
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(root&&root.document){
    const data=root.rsReviewsData;
    const cards=api.clean(data?.items);
    let last=-2;
    root.rsReviews={
      seconds:cards.length?api.SLOT_SECONDS:0,
      manualSecond:api.manualSecond,
      reset(){last=-2;},
      render(second){
        const doc=root.document;
        const index=api.cardIndex(second,cards.length);
        if(index===last)return;
        const restart=index===0&&last===-2;
        const card=cards[index];
        const label=doc.getElementById("rs-review-label");
        const stars=doc.getElementById("rs-review-stars");
        const quote=doc.getElementById("rs-review-quote");
        const by=doc.getElementById("rs-review-by");
        const count=doc.getElementById("rs-review-count");
        const score=doc.getElementById("rs-review-score");
        const frame=doc.getElementById("rs-review-card");
        if(!label||!stars||!quote||!by||!count||!score||!frame)return;
        last=index;
        label.textContent=card?"STIMMEN AUS GOOGLE-REZENSIONEN":"VORSCHAU · REGIOSNACK TV";
        stars.textContent=card?"★".repeat(card.stars)+"☆".repeat(5-card.stars):"";
        stars.setAttribute("aria-label",card?card.stars+" von 5 Sternen":"");
        quote.textContent=card?(card.quote?"„"+card.quote+"“":card.detail):"Hier erscheinen eure Google-Rezensionen.";
        quote.classList.toggle("rs-review-detail",!!card&&!card.quote);
        score.textContent=Number.isFinite(data?.score)&&Number.isInteger(data?.total)?data.score.toLocaleString("de-DE")+" / 5 · "+data.total+" Rezensionen":"";
        by.textContent=card?(card.by?"Google-Rezension · "+card.by:"Google-Rezension"):"Bahnhof Langerwehe";
        count.textContent=cards.length>1?(index+1)+" / "+cards.length:"";
        frame.classList.remove("rs-review-enter-left","rs-review-enter-right");
        if(restart)void frame.offsetWidth;
        frame.classList.add(index%2?"rs-review-enter-left":"rs-review-enter-right");
      }
    };
  }
})(typeof window==="undefined"?null:window,function(){
  "use strict";
  const SLOT_SECONDS=120;
  const copy=(value,max)=>typeof value==="string"?value.trim().slice(0,max):"";
  function clean(items){
    if(!Array.isArray(items))return [];
    return items.filter(x=>x&&Number.isInteger(x.stars)&&x.stars>=1&&x.stars<=5&&(copy(x.quote,170)||copy(x.detail,100)))
      .slice(0,8).map(x=>({stars:x.stars,quote:copy(x.quote,170),detail:copy(x.detail,100),by:copy(x.by,65)}));
  }
  function manualSecond(value,now){
    const since=value?.since;
    if(!Number.isSafeInteger(since)||since<=0||since>now||now-since>=SLOT_SECONDS*1000)return null;
    return Math.floor((now-since)/1000);
  }
  function cardIndex(second,count){
    if(!count)return -1;
    return Math.min(count-1,Math.floor(Math.max(0,Number(second)||0)*count/SLOT_SECONDS));
  }
  return {SLOT_SECONDS,clean,cardIndex,manualSecond};
});
