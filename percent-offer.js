/* Shared discount schedule and TV overlay. The offer is valid on its activation day (Berlin). */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root&&root.document)root.rsPct=api;
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  const SHOW_MS=60000, CYCLE_MS=240000;
  const berlinDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'});
  const validTime=t=>typeof t==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
  const label=t=>validTime(t)?'Ab '+(t.endsWith(':00')?Number(t.slice(0,2)):t)+' Uhr':'Jetzt';
  function valid(offer){
    return !!offer&&typeof offer.product==='string'&&offer.product.trim().length>0&&offer.product.length<=110&&
      Number.isInteger(offer.percent)&&offer.percent>=1&&offer.percent<=100&&
      Number.isSafeInteger(offer.started)&&offer.started>0&&offer.started<=8640000000000000&&
      (offer.from===''||validTime(offer.from));
  }
  function phase(offer,now){
    if(!valid(offer)||!Number.isFinite(now)||now<offer.started||berlinDay.format(offer.started)!==berlinDay.format(now))return null;
    return (now-offer.started)%CYCLE_MS;
  }
  function attach(win){
    const doc=win.document, box=doc.getElementById('rs-percent-bean');
    if(!box||new URLSearchParams(win.location.search).has('preview'))return;
    const time=box.querySelector('[data-pct-time]'),product=box.querySelector('[data-pct-product]'),discount=box.querySelector('[data-pct-value]');
    let offer=null, key='';
    function sync(){
      const now=Date.now()+(Number(win.rsServerTimeOffset)||0), at=phase(offer,now);
      const review=win.rsReviews?.manualSecond?.(win.rsReviewRun,now);
      const bean=doc.getElementById('rs-bean-spot');
      const blocked=doc.hidden||win.rsRemoteBlank||win.rsOtherOverlayActive||win.rsWdrPrivateLocked||
        win.rsLiveStream?.pictureReserved()||(review!=null)||doc.getElementById('christmasWheel')?.classList.contains('on')||
        (bean&&!bean.hidden)||(win.rsRemoteMode==='elfad'&&doc.getElementById('rsElfAd')?.hidden===false);
      const showing=at!==null&&at<SHOW_MS&&!blocked;
      if(!showing){box.hidden=true;win.rsPercentBeanVisible=false;key='';return;}
      const next=JSON.stringify(offer);
      if(next!==key){
        time.textContent=label(offer.from);product.textContent=offer.product;discount.textContent=offer.percent+' % günstiger';
        key=next;
      }
      box.classList.toggle('rs-pct-exit',at>=SHOW_MS-850);
      box.hidden=false;
      win.rsPercentBeanVisible=true;
    }
    win.setInterval(sync,200);
    return value=>{offer=valid(value)?value:null;sync()};
  }
  return {SHOW_MS,CYCLE_MS,valid,validTime,label,phase,attach};
});