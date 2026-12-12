(function(win){
  "use strict";
  const doc=win.document;
  const demo={source:new URL("stream-test/test.mp4",doc.baseURI).href,title:"● TESTSIGNAL · REGIOSNACK",loop:true};
  // The official WDR 2 event feed, not the linear WDR television channel.
  const WDR_URL="https://wdrevent.akamaized.net/hls/live/2016699/wdr_msl4_wdrevent4/master.m3u8";
  const WDR_START=Date.parse("2026-12-12T00:00:00+01:00"), WDR_END=Date.parse("2026-12-16T22:00:00+01:00");
  const onsiteParam=new URLSearchParams(win.location.search).get("vorort");
  const onsiteKey="rsWdrOnsite2026";
  function atOnsiteDisplay(authorized){
    if(!authorized)return false;
    if(onsiteParam==="0"){try{win.localStorage.removeItem(onsiteKey);}catch{}return false;}
    if(onsiteParam==="1"){try{win.localStorage.setItem(onsiteKey,"1");}catch{}return true;}
    try{return win.localStorage.getItem(onsiteKey)==="1";}catch{return false;}
  }
  const HLS_URL="https://cdn.jsdelivr.net/npm/hls.js@1.7.4/dist/hls.min.js";
  const HLS_SRI="sha384-p9vgU/7IYJWd3I4STrtqxqR/2cAQlhIX7D/HrTnIMEjjcUox165b7se7sxmm3zDg";
  let sdk=null;
  function hlsSdk(){
    if(win.Hls)return Promise.resolve(win.Hls);
    if(!sdk)sdk=new Promise((resolve,reject)=>{
      const s=doc.createElement("script");s.src=HLS_URL;s.integrity=HLS_SRI;s.crossOrigin="anonymous";
      s.onload=()=>win.Hls?resolve(win.Hls):reject();
      s.onerror=()=>{s.remove();reject();};
      doc.head.append(s);
    }).catch(error=>{sdk=null;throw error;});
    return sdk;
  }
  function playback(video,source,ready,failed){
    let hls=null,closed=false,nativeActive=false,hasPlayed=false,sourceTimer;
    const tracks=video.textTracks;
    const captionsOff=()=>{if(tracks)for(let i=0;i<tracks.length;i++){const t=tracks[i];if((t.kind==="captions"||t.kind==="subtitles")&&t.mode!=="disabled")t.mode="disabled";}};
    tracks?.addEventListener?.("addtrack",captionsOff);
    tracks?.addEventListener?.("change",captionsOff);
    video.addEventListener("loadedmetadata",captionsOff);
    const cleanup=()=>{
      closed=true;win.clearTimeout(sourceTimer);hls?.destroy();
      tracks?.removeEventListener?.("addtrack",captionsOff);tracks?.removeEventListener?.("change",captionsOff);
      video.removeEventListener("loadedmetadata",captionsOff);video.removeEventListener("error",nativeError);
      video.removeEventListener("playing",started);
    };
    const nativeCapable=()=>!!video.canPlayType("application/vnd.apple.mpegurl");
    const started=()=>{hasPlayed=true;win.clearTimeout(sourceTimer);};
    const cannotPlay=()=>{if(!closed)failed();};
    function nativeError(){
      if(!closed&&nativeActive){nativeActive=false;video.removeEventListener("error",nativeError);cannotPlay();}
    }
    function native(){
      if(closed)return;
      if(nativeCapable()){
        nativeActive=true;video.addEventListener("error",nativeError);
        video.src=source;captionsOff();ready();
      }else cannotPlay();
    }
    function startSdk(canRevertToNative){
      hlsSdk().then(Hls=>{
        if(closed)return;
        if(!Hls.isSupported()){if(canRevertToNative)native();else cannotPlay();return;}
        hls=new Hls({enableWorker:false,enableWebVTT:false,enableIMSC1:false,enableCEA708Captions:false,renderTextTracksNatively:false,capLevelToPlayerSize:false,startLevel:0,maxBufferLength:24,lowLatencyMode:false,liveSyncDurationCount:5});
        const selectGerman=()=>{
          if(closed)return;
          const index=hls.audioTracks.findIndex(t=>String(t.name||"").trim().toLowerCase()==="deutsch");
          if(index!==-1&&hls.audioTrack!==index)hls.audioTrack=index;
        };
        hls.subtitleDisplay=false;
        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED,selectGerman);
        hls.on(Hls.Events.MANIFEST_PARSED,()=>{if(!closed){let cap=0;
          for(let i=0;i<hls.levels.length;i++)if(hls.levels[i].height<=360)cap=i;
          hls.autoLevelCapping=cap;hls.subtitleTrack=-1;captionsOff();selectGerman();ready();}});
        hls.on(Hls.Events.ERROR,(_,error)=>{if(closed||!error.fatal)return;
          if(canRevertToNative&&!hasPlayed&&nativeCapable()){const old=hls;hls=null;old.destroy();native();}
          else cannotPlay();});
        hls.loadSource(source);hls.attachMedia(video);
      }).catch(()=>{if(canRevertToNative)native();else cannotPlay();});
    }
    sourceTimer=win.setTimeout(cannotPlay,25000);
    video.addEventListener("playing",started);
    startSdk(true);
    return cleanup;
  }
  const own=win.rsLiveStreamController?.attach(win,{remote:true,...demo});
  if(!own)return;
  const privateSource={source:WDR_URL,title:"WDR 2 WEIHNACHTSWUNDER · LIVE",loop:false,holdPicture:true,continuous:true,mutedAutoplay:true,adapter:playback};
  let wdrRunning=false, commandSince=null, localSince=null;
  const update=own.update;
  own.update=(now,...args)=>{
    if(wdrRunning&&now>=WDR_END){wdrRunning=false;own.setRemote(null,now);}
    return update(now,...args);
  };
  win.rsLiveStream=own;
  win.rsSetLiveTest=(value,ok)=>{
    const now=Date.now();
    const requested=ok===true&&value?.on===true&&Number.isSafeInteger(value.since)&&value.since>0&&value.since<=now+10000;
    const isWdr=requested&&value.kind==="wdr-private";
    const onsite=atOnsiteDisplay(ok===true);
    wdrRunning=onsite&&isWdr&&value.privateConfirmed===true&&value.since>=WDR_START&&now>=WDR_START&&now<WDR_END;
    win.rsWdrPrivateLocked=!!(onsite&&isWdr&&!wdrRunning&&now>=WDR_START&&now<WDR_END);
    if(wdrRunning){
      // A reopened TV should lead with the picture even if the command has been on for a while.
      if(commandSince!==value.since){commandSince=value.since;localSince=now;}
      own.setRemote({...value,since:localSince},now,privateSource);
    }else{
      commandSince=localSince=null;
      if(requested&&(value.kind==="demo"||value.kind===undefined))own.setRemote(value,now,demo);
      else own.setRemote(null,now);
    }
  };
})(window);
