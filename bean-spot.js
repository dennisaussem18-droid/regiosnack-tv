(function(root,factory){
  const api=factory();
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(root&&root.document)api.attach(root);
})(typeof window==="undefined"?null:window,function(){
  "use strict";
  const MIN_MS=8*60*1000,MAX_MS=18*60*1000;
  const LINES=[
    ["Na, schon","Kaffee gehabt?"],
    ["Pommes lösen","fast alles."],
    ["Zug verpasst?","Snack passt."],
    ["Erst mal Kaffee.","Dann weiter."],
    ["Eilmeldung:","Pommeshunger!"],
    ["Heute pünktlich:","dein Appetit."],
    ["Nur kurz gucken?","Kenn ich."],
    ["Achtung,","Snackverkehr!"],
    ["Nächster Halt:","RegioSnack."],
    ["Team knusprig?","Ich auch."],
    ["Bohne mit","großen Plänen."],
    ["Hup hup.","Snackpause!"],
    ["Gleis frei","für Pommes."],
    ["Mehr Crêpes,","weniger Stress."]
  ];
  function newSigns(random=Math.random,last=-1){
    let remaining=[];
    return ()=>{
      if(!remaining.length)remaining=LINES.map((_,i)=>i);
      const choices=remaining.filter(i=>i!==last);
      const eligible=choices.length?choices:remaining;
      const i=eligible[Math.floor(Math.min(.999999999,Math.max(0,random()))*eligible.length)];
      remaining.splice(remaining.indexOf(i),1);
      last=i;
      return {i,lines:LINES[i]};
    };
  }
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
    let lastSign=-1,signStorage=null;
    try{signStorage=win.sessionStorage;const stored=signStorage?.getItem("rsBeanSign");if(stored!=null)lastSign=Number(stored);}catch{}
    const nextSign=newSigns(Math.random,lastSign),top=doc.getElementById("rs-bean-sign-top"),bottom=doc.getElementById("rs-bean-sign-bottom");
    function prepareSign(){
      const {i,lines}=nextSign();
      if(top&&bottom){
        top.textContent=lines[0];bottom.textContent=lines[1];
        overlay.setAttribute("aria-label","RegioBean: "+lines.join(" "));
      }
      try{signStorage?.setItem("rsBeanSign",String(i));}catch{}
    }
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
      prepareSign();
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
        hidden:doc.hidden,blank:win.rsRemoteBlank,overlay:win.rsOtherOverlayActive||win.rsPercentBeanVisible,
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
  return {MIN_MS,MAX_MS,newClock,newSigns,blocked,freshCommand,attach};
});
