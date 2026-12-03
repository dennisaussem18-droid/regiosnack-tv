(function(root,factory){
  const api=factory();
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(root&&root.document)api.attach(root);
})(typeof window==="undefined"?null:window,function(){
  "use strict";
  const MIN_MS=8*60*1000,MAX_MS=18*60*1000;
  const NORMAL=new Set(["menu","coffee","crepes","hours","weather"]);
  function newClock(start,random=Math.random){
    let due=0;
    function later(now){
      due=now+MIN_MS+Math.floor(Math.max(0,Math.min(1,random()))*(MAX_MS-MIN_MS));
    }
    later(start);
    return {ready:(now,blocked)=>!blocked&&now>=due,later,next:()=>due};
  }
  function blocked(state){
    return !!(state.hidden||state.blank||state.overlay||state.wheel||state.stream||state.reduced||
      (state.remoteMode&&state.remoteMode!=="auto")||!NORMAL.has(state.mode));
  }
  function attach(win){
    const doc=win.document,query=new URLSearchParams(win.location.search);
    const preview=query.get("preview")==="bean";
    if(query.has("monitor")||(!preview&&query.has("preview")))return;
    const overlay=doc.getElementById("rs-bean-spot"),face=overlay?.querySelector(".rs-bean-face");
    if(!overlay||!face)return;
    const clock=newClock(Date.now()),duration=10000;
    let active=false,stopTimer=null;
    function finish(){
      if(!active)return;
      active=false;overlay.hidden=true;
      win.clearTimeout(stopTimer);
      clock.later(Date.now());
      if(preview)win.setTimeout(start,1100);
    }
    function start(){
      if(active||!face.complete||!face.naturalWidth)return;
      active=true;
      overlay.hidden=false;
      stopTimer=win.setTimeout(finish,duration);
    }
    if(preview){
      if(face.complete)start();
      else face.addEventListener("load",start,{once:true});
      return;
    }
    win.setInterval(()=>{
      const now=Date.now(),stream=win.rsLiveStream?.state();
      const busy=blocked({
        hidden:doc.hidden,blank:win.rsRemoteBlank,overlay:win.rsOtherOverlayActive,
        wheel:doc.getElementById("christmasWheel")?.classList.contains("on"),
        stream:stream&&stream!=="off",mode:win.rsActualMode,remoteMode:win.rsRemoteMode,
        reduced:win.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      });
      if(active){
        if(busy)finish();
        return;
      }
      if(clock.ready(now,busy))start();
    },350);
  }
  return {MIN_MS,MAX_MS,newClock,blocked,attach};
});
