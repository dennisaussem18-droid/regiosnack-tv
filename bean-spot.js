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
    const overlay=doc.getElementById("rs-bean-spot"),v=doc.getElementById("rs-bean-video");
    if(!overlay||!v)return;
    const clock=newClock(Date.now());
    let active=false,startedAt=0,displayedAt=0;
    v.muted=true;
    function finish(){
      if(!active)return;
      active=false;displayedAt=0;overlay.hidden=true;
      v.pause();v.removeAttribute("src");v.load();
      clock.later(Date.now());
    }
    function start(now){
      if(active)return;
      active=true;startedAt=now;displayedAt=0;
      v.loop=preview;
      v.src="regiobean-auftritt.mp4?v=1";
      try{Promise.resolve(v.play()).catch(finish);}catch{finish();}
    }
    v.addEventListener("playing",()=>{
      if(active){displayedAt=Date.now();overlay.hidden=false;}
    });
    v.addEventListener("ended",finish);
    v.addEventListener("error",finish);
    if(preview){
      start(Date.now());
      const btn=doc.getElementById("rs-bean-replay");
      function hint(){if(btn)btn.hidden=active;}
      if(btn){
        btn.hidden=false;btn.onclick=()=>{start(Date.now());hint();};
        v.addEventListener("playing",hint);
        v.addEventListener("error",hint);
        win.setInterval(hint,500);
      }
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
        if(busy||(!displayedAt&&now-startedAt>5000)||(displayedAt&&now-displayedAt>8000))finish();
        return;
      }
      if(clock.ready(now,busy))start(now);
    },350);
  }
  return {MIN_MS,MAX_MS,newClock,blocked,attach};
});
