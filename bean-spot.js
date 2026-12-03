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
  const MANUAL_MS=45000;
  function freshCommand(value,now,seen){return Number.isSafeInteger(value)&&value>seen&&value>0&&value<=now+5000&&now-value<MANUAL_MS;}
  function blocked(state,manual=false){
    if(state.hidden||state.blank||state.overlay||state.wheel)return true;
    if(manual)return false;
    return !!(state.stream||state.reduced||
      (state.remoteMode&&state.remoteMode!=="auto")||!NORMAL.has(state.mode));
  }
  function attach(win){
    const doc=win.document,query=new URLSearchParams(win.location.search);
    const preview=query.get("preview")==="bean";
    if(query.has("monitor")||(!preview&&query.has("preview")))return;
    const overlay=doc.getElementById("rs-bean-spot"),face=overlay?.querySelector(".rs-bean-face");
    if(!overlay||!face)return;
    const clock=newClock(Date.now()),duration=10000;
    let active=false,stopTimer=null,manualRun=false,seenCommand=0;
    try{seenCommand=Number(win.sessionStorage?.getItem("rsBeanStarted"))||0;}catch{}
    function finish(){
      if(!active)return;
      active=false;overlay.hidden=true;
      win.clearTimeout(stopTimer);
      clock.later(Date.now());
      if(preview)win.setTimeout(start,1100);
    }
    function start(manual=false){
      if(active||!face.complete||!face.naturalWidth)return false;
      active=true;manualRun=manual===true;
      overlay.hidden=false;
      stopTimer=win.setTimeout(finish,duration);
      return true;
    }
    if(preview){
      if(face.complete)start();
      else face.addEventListener("load",start,{once:true});
      return;
    }
    win.setInterval(()=>{
      const now=Date.now(),stream=win.rsLiveStream?.state();
      const state={
        hidden:doc.hidden,blank:win.rsRemoteBlank,overlay:win.rsOtherOverlayActive,
        wheel:doc.getElementById("christmasWheel")?.classList.contains("on"),
        stream:stream&&stream!=="off",mode:win.rsActualMode,remoteMode:win.rsRemoteMode,
        reduced:win.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      };
      if(active){
        if(blocked(state,manualRun))finish();
        return;
      }
      const request=win.rsBeanRun;
      const serverNow=now+(Number(win.rsServerTimeOffset)||0);
      if(freshCommand(request,serverNow,seenCommand)&&!blocked(state,true)&&start(true)){
        seenCommand=request;
        try{win.sessionStorage?.setItem("rsBeanStarted",String(request));}catch{}
        win.rsBeanStarted=request;
        win.rsReportBeanStart?.();
        return;
      }
      if(clock.ready(now,blocked(state)))start();
    },350);
  }
  return {MIN_MS,MAX_MS,newClock,blocked,freshCommand,attach};
});
