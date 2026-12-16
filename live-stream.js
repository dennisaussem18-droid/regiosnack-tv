(function(root,factory){
  const api=factory();
  if (typeof module!=="undefined"&&module.exports) module.exports=api;
  if (root&&root.document) { root.rsLiveStreamController=api; root.rsLiveStream=api.attach(root,root.rsLiveStreamConfig||{}); }
})(typeof window==="undefined"?null:window,function(){
  "use strict";
  const PICTURE_SECONDS=600;
  function normalize(config) {
    const start=Date.parse(config.startsAt), end=config.continuous===true?Infinity:Date.parse(config.endsAt);
    let source="";
    try {
      const url=new URL(config.source);
      if(url.protocol==="https:"&&url.hostname&&!url.username&&!url.password)source=url.href;
    } catch {}
    return Object.freeze({enabled:config.enabled===true&&!!source&&Number.isFinite(start)&&(Number.isFinite(end)||end===Infinity)&&end>start,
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
    let loadAdapter=null, holdPicture=false, pinnedPicture=false, loopOverride=null, disposal=null, loadId=0, mediaReady=true, mediaError=false, lastLoad=-Infinity, allowMutedAutoplay=false, silentFallback=false;
    function cleanup(){loadId++;if(disposal){disposal();disposal=null;}}
    function openMedia(now){
      cleanup();mediaReady=false;mediaError=false;lastLoad=now;
      const id=loadId;
      if(loopOverride!==null)video.loop=loopOverride;
      if(!loadAdapter){video.src=cfg.source;mediaReady=true;return;}
      try{
        disposal=loadAdapter(video,cfg.source,()=>{
          if(active&&id===loadId){mediaReady=true;mediaError=false;draw();}
        },()=>{
          if(active&&id===loadId){mediaReady=false;mediaError=true;playing=false;draw();}
        });
      }catch{mediaError=true;}
    }
    const locks=new Map();
    let baseVolume=video.volume;
    const pictureReserved=()=>active&&showImage&&holdPicture&&(!pinnedPicture||!mediaError);
    const pictureReady=()=>active&&showImage&&playing&&!video.paused;
    function draw(){
      const reserved=pictureReserved();
      panel.classList.toggle("rs-live-visible",reserved||pictureReady());
      panel.parentElement?.classList.toggle("rs-live-reserved",reserved&&!pinnedPicture);
      panel.parentElement?.classList.toggle("rs-wdr-split",reserved&&pinnedPicture);
      button.hidden=!active||!needsGesture;
    }
    function syncMute(){
      const level=Math.min(1,...locks.values());
      video.muted=silentFallback||level===0;
      video.volume=baseVolume*(level||1);
    }
    function stop(){
      if(!active)return;
      active=false;playing=false;needsGesture=false;session++;attempt=null;lastRetry=-Infinity;cleanup();mediaError=false;
      silentFallback=false;syncMute();
      video.pause();video.removeAttribute("src");video.load();
      const resume=resumeRadio;resumeRadio=false;
      if(resume)radio.play().catch(()=>{});
      draw();
    }
    function start(now){
      if(active)return;
      active=true;playing=false;needsGesture=false;badge.textContent=cfg.title;openMedia(now);
    }
    function pauseRadio(){
      if(!silentFallback&&!radio.paused){resumeRadio=true;radio.pause();}
    }
    function play(gesture){
      if(!active||!mediaReady||attempt||(!gesture&&needsGesture))return;
      const token=session;
      lastRetry=Date.now();
      if(gesture){silentFallback=false;syncMute();}
      const startPlayback=()=>{
        try{return Promise.resolve(video.play());}catch(e){return Promise.reject(e);}
      };
      attempt=startPlayback().catch(error=>{
        if(token!==session||!active||gesture||!allowMutedAutoplay||error?.name!=="NotAllowedError")throw error;
        silentFallback=true;syncMute();
        return startPlayback();
      }).then(()=>{
        if(token!==session||!active)return;
        playing=true;needsGesture=silentFallback;pauseRadio();draw();
      },error=>{
        if(token!==session||!active)return;
        playing=false;needsGesture=error?.name==="NotAllowedError";draw();
      }).finally(()=>{if(token===session)attempt=null;});
    }
    button.addEventListener("click",()=>play(true));
    radio.addEventListener("play",()=>{if(active&&playing)pauseRadio();});
    video.addEventListener("playing",()=>{if(active){playing=true;needsGesture=silentFallback;draw();}});
    for(const ev of ["waiting","stalled","error","pause","ended"]){
      video.addEventListener(ev,()=>{playing=false;draw();});
    }
    return {
      setRemote(value,now=Date.now(),settings=raw){
        if(!remote)return;
        const since=Number(value?.since),requestedUntil=Number(value?.until);
        const continuous=settings.continuous===true;
        const until=continuous?Infinity:Math.min(requestedUntil,since+60*60*1000);
        const allowed=value?.on===true&&Number.isSafeInteger(since)&&(continuous||(Number.isSafeInteger(requestedUntil)&&Number.isSafeInteger(until)))&&since>0&&since<=now+10000&&until>now&&until>since;
        if(!allowed){
          if(cfg.enabled)stop();
          cfg=normalize({...raw,enabled:false});
          return;
        }
        const wanted=normalize({...settings,enabled:true,startsAt:new Date(since).toISOString(),endsAt:continuous?undefined:new Date(until).toISOString()});
        const adapter=typeof settings.adapter==="function"?settings.adapter:null;
        const loop=typeof settings.loop==="boolean"?settings.loop:null;
        const keepPicture=settings.holdPicture===true, pinPicture=settings.pinPicture===true;
        if(cfg.enabled&&holdPicture===keepPicture&&pinnedPicture===pinPicture&&cfg.start===since&&cfg.end===until&&cfg.source===wanted.source&&loadAdapter===adapter&&loopOverride===loop)return;
        stop();
        cfg=wanted;loadAdapter=adapter;holdPicture=keepPicture;pinnedPicture=pinPicture;loopOverride=loop;allowMutedAutoplay=settings.mutedAutoplay===true;
      },
      state(){
        if(!active)return "off";
        if(needsGesture)return "await-audio";
        if(mediaError)return "source-error";
        if(!playing||video.paused)return "loading";
        return showImage?"picture":"audio";
      },
      update(now,ordinarySeconds,suppressPicture,blank){
        const position=slot(cfg,now,ordinarySeconds,pictureSeconds);
        if(!position||blank){stop();return position?.regularPhase??null;}
        start(now);
        showImage=pinnedPicture||(position.image&&!suppressPicture);
        if((mediaError||video.error||video.ended)&&now-lastLoad>15000&&!needsGesture){
          openMedia(now);
        }
        if(mediaReady&&video.paused&&now-lastRetry>15000&&!needsGesture)play(false);
        draw();
        // Keep the normal rotation running when audio is blocked or the stream is loading.
        return pinnedPicture?Math.floor(now/1000)%ordinarySeconds:position.image?null:position.regularPhase;
      },
      wdrRightPhase(now,ordinarySeconds){
        if(!pinnedPicture||!pictureReserved()||!Number.isFinite(ordinarySeconds)||ordinarySeconds<=0)return null;
        const phase=Math.floor(Math.max(0,now-cfg.start)/1000)%(pictureSeconds+ordinarySeconds);
        return {trains:phase<pictureSeconds,normalPhase:Math.max(0,phase-pictureSeconds)};
      },
      imageVisible:pictureReady,
      pictureReserved,
      tryPlayFromUser(){play(true);},
      duck(key,on,multiplier=0){
        if(on)locks.set(key,Math.max(0,Math.min(1,Number(multiplier)||0)));else locks.delete(key);
        syncMute();
      },
      setVolume(value){baseVolume=Math.max(0,Math.min(1,Number(value)||0));syncMute();},
      cancelRadioResume(){resumeRadio=false;}
    };
  }
  return {normalize,slot,attach,PICTURE_SECONDS};
});
