(function(root,factory){
  const api=factory();
  if (typeof module!=="undefined"&&module.exports) module.exports=api;
  if (root&&root.document) { root.rsLiveStreamController=api; root.rsLiveStream=api.attach(root,root.rsLiveStreamConfig||{}); }
})(typeof window==="undefined"?null:window,function(){
  "use strict";
  const PICTURE_SECONDS=600;
  function normalize(config) {
    const start=Date.parse(config.startsAt), end=Date.parse(config.endsAt);
    let source="";
    try {
      const url=new URL(config.source);
      if(url.protocol==="https:"&&url.hostname&&!url.username&&!url.password)source=url.href;
    } catch {}
    return Object.freeze({enabled:config.enabled===true&&!!source&&Number.isFinite(start)&&Number.isFinite(end)&&end>start,
      source,start,end,title:typeof config.title==="string"?config.title.slice(0,100):"Livestream"});
  }
  function slot(config,now,ordinarySeconds,pictureSeconds=PICTURE_SECONDS){
    if (!config.enabled||now<config.start||now>=config.end) return null;
    const phase=Math.floor((now-config.start)/1000)%(ordinarySeconds+pictureSeconds);
    return {image:phase<pictureSeconds,regularPhase:Math.max(0,phase-pictureSeconds)};
  }
  function attach(win,raw,pictureSeconds=PICTURE_SECONDS){
    const doc=win.document, remote=raw.remote===true;
    let cfg=normalize(raw);
    const params=new URLSearchParams(win.location.search);
    if((!cfg.enabled&&!remote)||params.has("preview")||params.has("monitor")) return null;
    const panel=doc.getElementById("rs-live-panel"), video=doc.getElementById("rs-live-video");
    const button=doc.getElementById("rs-live-unlock"), badge=doc.getElementById("rs-live-title");
    const radio=doc.getElementById("rs-radio");
    if(!panel||!video||!button||!badge||!radio)return null;
    badge.textContent=cfg.title;
    let active=false,showImage=false,playing=false,needsGesture=false,resumeRadio=false,attempt=null,session=0,lastRetry=-Infinity;
    const locks=new Set();
    function draw(){
      panel.classList.toggle("rs-live-visible",active&&showImage&&playing&&!video.paused);
      button.hidden=!active||!needsGesture;
    }
    function stop(){
      if(!active)return;
      active=false;playing=false;needsGesture=false;session++;attempt=null;lastRetry=-Infinity;
      video.pause();video.removeAttribute("src");video.load();
      const resume=resumeRadio;resumeRadio=false;
      if(resume)radio.play().catch(()=>{});
      draw();
    }
    function start(){
      if(active)return;
      active=true;playing=false;needsGesture=false;video.src=cfg.source;
    }
    function play(gesture){
      if(!active||attempt||(!gesture&&needsGesture))return;
      const token=session;
      lastRetry=Date.now();
      let pending;
      try{pending=video.play();}catch(e){if(e.name==="NotAllowedError")needsGesture=true;draw();return;}
      attempt=Promise.resolve(pending).then(()=>{
        if(token!==session||!active)return;
        playing=true;needsGesture=false;
        if(!radio.paused){resumeRadio=true;radio.pause();}
        draw();
      },error=>{
        if(token!==session||!active)return;
        playing=false;needsGesture=error?.name==="NotAllowedError";draw();
      }).finally(()=>{if(token===session)attempt=null;});
    }
    button.addEventListener("click",()=>play(true));
    radio.addEventListener("play",()=>{if(active&&playing){resumeRadio=true;radio.pause();}});
    video.addEventListener("playing",()=>{if(active){playing=true;needsGesture=false;draw();}});
    for(const ev of ["waiting","stalled","error","pause","ended"]){
      video.addEventListener(ev,()=>{playing=false;draw();});
    }
    return {
      setRemote(value,now=Date.now()){
        if(!remote)return;
        const since=Number(value?.since),requestedUntil=Number(value?.until);
        const until=Math.min(requestedUntil,since+60*60*1000);
        const allowed=value?.on===true&&Number.isSafeInteger(since)&&Number.isSafeInteger(requestedUntil)&&Number.isSafeInteger(until)&&since>0&&since<=now+10000&&until>now&&until>since;
        if(!allowed){
          if(cfg.enabled)stop();
          cfg=normalize({...raw,enabled:false});
          return;
        }
        if(cfg.enabled&&cfg.start===since&&cfg.end===until)return;
        stop();
        cfg=normalize({...raw,enabled:true,startsAt:new Date(since).toISOString(),endsAt:new Date(until).toISOString()});
      },
      state(){
        if(!active)return "off";
        if(needsGesture)return "await-audio";
        if(!playing||video.paused)return "loading";
        return showImage?"picture":"audio";
      },
      update(now,ordinarySeconds,suppressPicture,blank){
        const position=slot(cfg,now,ordinarySeconds,pictureSeconds);
        if(!position||blank){stop();return position?.regularPhase??null;}
        start();
        showImage=position.image&&!suppressPicture;
        if((video.paused||video.ended||video.error)&&now-lastRetry>15000&&!needsGesture){
          if(video.ended||video.error)video.src=cfg.source;
          play(false);
        }
        draw();
        // Keep the normal rotation running when audio is blocked or the stream is loading.
        return position.image?null:position.regularPhase;
      },
      imageVisible(){return active&&showImage&&playing&&!video.paused;},
      duck(key,on){
        if(on)locks.add(key);else locks.delete(key);
        video.muted=locks.size>0;
      },
      setVolume(value){video.volume=Math.max(0,Math.min(1,Number(value)||0));},
      cancelRadioResume(){resumeRadio=false;}
    };
  }
  return {normalize,slot,attach,PICTURE_SECONDS};
});
