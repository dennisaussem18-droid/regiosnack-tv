(function(win){
  "use strict";
  const doc=win.document;
  const localButton=doc.getElementById("rs-wdr-private-local");
  const localStatus=doc.getElementById("rs-wdr-local-status");
  const demo={source:new URL("stream-test/test.mp4",doc.baseURI).href,title:"● TESTSIGNAL · REGIOSNACK",loop:true};
  const WDR_URL="https://wdr-live.ard-mcdn.de/wdr/live/hls/de/master.m3u8";
  const HLS_URL="https://cdn.jsdelivr.net/npm/hls.js@1.7.4/dist/hls.min.js";
  const HLS_SRI="sha384-p9vgU/7IYJWd3I4STrtqxqR/2cAQlhIX7D/HrTnIMEjjcUox165b7se7sxmm3zDg";
  const PRIVATE_TIME=60*60*1000;
  let sdk=null,allowedAt=0,allowedUntil=0,authorized=false,control=null;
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
  if(!own||!localButton)return;
  const privateSource={source:WDR_URL,title:"● WDR FERNSEHEN · PRIVATTEST",loop:false,holdPicture:true,adapter:playback};
  const remoteActive=(value,now)=>value?.on===true&&Number.isSafeInteger(value.since)&&Number.isSafeInteger(value.until)&&value.since>0&&value.since<=now+10000&&value.until>now;
  let lastRemote=undefined,lastAuth=undefined,requestSince=0;
  function apply(now=Date.now()){
    const request=authorized&&remoteActive(control,now),wdr=request&&control.kind==="wdr-private";
    const nextSince=wdr?control.since:0;
    if(!authorized||nextSince!==requestSince){allowedAt=0;allowedUntil=0;}
    requestSince=nextSince;
    const locallyAllowed=authorized&&allowedUntil>now;
    win.rsWdrPrivateLocked=!!(wdr&&!locallyAllowed);
    localButton.hidden=!authorized||(!wdr&&!locallyAllowed);
    localButton.textContent=locallyAllowed?"WDR-Privattest stoppen":"WDR privat starten (nur ohne Zuschauer)";
    localButton.setAttribute("aria-pressed",String(locallyAllowed));
    if(!request){own.setRemote(null,now);return;}
    if(wdr){
      if(!locallyAllowed){own.setRemote(null,now);return;}
      own.setRemote({...control,since:Math.max(control.since,allowedAt),until:Math.min(control.until,allowedUntil)},now,privateSource);
    }else if(control.kind==="demo"||control.kind===undefined)own.setRemote(control,now,demo);
    else own.setRemote(null,now);
  }
  localButton.addEventListener("click",event=>{
    if(event?.isTrusted!==true||!authorized||!remoteActive(control,Date.now())||control.kind!=="wdr-private")return;
    const now=Date.now();
    if(allowedUntil>now){allowedUntil=0;allowedAt=0;}
    else {
      allowedAt=now;allowedUntil=now+PRIVATE_TIME;
    }
    apply(now);win.updateRotation?.();if(allowedUntil>now)own.tryPlayFromUser?.();
  });
  const controlOrigin=own.update;
  own.update=(now,...args)=>{
    if((allowedUntil&&now>=allowedUntil)||(control?.until&&now>=control.until))apply(now);
    const result=controlOrigin(now,...args);
    if(localStatus){
      const on=authorized&&remoteActive(control,now)&&control.kind==="wdr-private";
      localStatus.hidden=!on;
      const state=own.state?.();
      const label=!on?"":allowedUntil<=now?"Privattest wartet auf Start am TV":({
        "await-audio":"Bitte „Testton starten“ drücken",
        "source-error":"WDR kann gerade nicht abgespielt werden",
        "picture":"WDR-Bild und Ton laufen",
        "audio":"WDR-Ton läuft"
      }[state]||"WDR lädt …");
      if(localStatus.textContent!==label)localStatus.textContent=label;
    }
    return result;
  };
  win.rsLiveStream=own;
  win.rsSetLiveTest=(value,ok)=>{
    if(value===lastRemote&&ok===lastAuth)return;
    lastRemote=value;lastAuth=ok;
    control=value;authorized=ok===true;apply();
  };
  apply();
})(window);
