(function(win){
  "use strict";
  const doc=win.document, query=new URLSearchParams(win.location.search);
  const localButton=doc.getElementById("rs-wdr-private-local");
  const demo={source:new URL("stream-test/test.mp4",doc.baseURI).href,title:"● TESTSIGNAL · REGIOSNACK",loop:true};
  const WDR_URL="https://wdr-live.ard-mcdn.de/wdr/live/hls/de/master.m3u8";
  const HLS_URL="https://cdn.jsdelivr.net/npm/hls.js@1.7.4/dist/hls.min.js";
  const HLS_SRI="sha384-p9vgU/7IYJWd3I4STrtqxqR/2cAQlhIX7D/HrTnIMEjjcUox165b7se7sxmm3zDg";
  const PRIVATE_TIME=20*60*1000;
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
    let hls=null,closed=false;
    const tracks=video.textTracks;
    const captionsOff=()=>{if(tracks)for(let i=0;i<tracks.length;i++){const t=tracks[i];if((t.kind==="captions"||t.kind==="subtitles")&&t.mode!=="disabled")t.mode="disabled";}};
    tracks?.addEventListener?.("addtrack",captionsOff);
    tracks?.addEventListener?.("change",captionsOff);
    video.addEventListener("loadedmetadata",captionsOff);
    const cleanup=()=>{
      closed=true;hls?.destroy();
      tracks?.removeEventListener?.("addtrack",captionsOff);tracks?.removeEventListener?.("change",captionsOff);
      video.removeEventListener("loadedmetadata",captionsOff);
    };
    const native=()=>{
      if(closed)return;
      if(video.canPlayType("application/vnd.apple.mpegurl")){video.src=source;captionsOff();ready();}
      else failed();
    };
    hlsSdk().then(Hls=>{
      if(closed)return;
      if(!Hls.isSupported()){native();return;}
      hls=new Hls({enableWorker:false,enableWebVTT:false,enableIMSC1:false,enableCEA708Captions:false,renderTextTracksNatively:false,capLevelToPlayerSize:true,maxBufferLength:12});
      const englishOff=()=>{
        if(closed)return;
        const index=hls.audioTracks.findIndex(t=>String(t.name||"").trim().toLowerCase()==="deutsch");
        if(index!==-1&&hls.audioTrack!==index)hls.audioTrack=index;
      };
      hls.subtitleDisplay=false;
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED,englishOff);
      hls.on(Hls.Events.MANIFEST_PARSED,()=>{if(!closed){hls.subtitleTrack=-1;captionsOff();englishOff();ready();}});
      hls.on(Hls.Events.ERROR,(_,error)=>{if(!closed&&error.fatal)failed();});
      hls.loadSource(source);hls.attachMedia(video);
    }).catch(native);
    return cleanup;
  }
  const own=win.rsLiveStreamController?.attach(win,{remote:true,...demo});
  if(!own||!localButton)return;
  const onPrivatePage=query.get("wdrtest")==="1";
  const privateSource={source:WDR_URL,title:"● WDR FERNSEHEN · PRIVATTEST",loop:false,adapter:playback};
  const remoteActive=(value,now)=>value?.on===true&&Number.isSafeInteger(value.since)&&Number.isSafeInteger(value.until)&&value.since>0&&value.since<=now+10000&&value.until>now;
  let lastRemote=undefined,lastAuth=undefined,wasRequested=false;
  function apply(now=Date.now()){
    const request=authorized&&remoteActive(control,now),wdr=request&&control.kind==="wdr-private";
    if(!authorized||(wasRequested&&!wdr)){allowedAt=0;allowedUntil=0;}
    wasRequested=wdr;
    const locallyAllowed=authorized&&onPrivatePage&&allowedUntil>now;
    win.rsWdrPrivateLocked=!!(wdr&&!locallyAllowed);
    localButton.hidden=!onPrivatePage||!authorized;
    localButton.textContent=locallyAllowed?"WDR-Privattest sperren":"WDR-Privattest freigeben";
    localButton.setAttribute("aria-pressed",String(locallyAllowed));
    if(!request){own.setRemote(null,now);return;}
    if(wdr){
      if(!locallyAllowed){own.setRemote(null,now);return;}
      own.setRemote({...control,since:Math.max(control.since,allowedAt),until:Math.min(control.until,allowedUntil)},now,privateSource);
    }else if(control.kind==="demo"||control.kind===undefined)own.setRemote(control,now,demo);
    else own.setRemote(null,now);
  }
  localButton.addEventListener("click",()=>{
    if(!onPrivatePage||!authorized)return;
    const now=Date.now();
    if(allowedUntil>now){allowedUntil=0;allowedAt=0;}
    else {
      if(!win.confirm("Nur privat testen: Sind keine Kunden oder Gäste im Sicht- und Hörbereich?"))return;
      allowedAt=now;allowedUntil=now+PRIVATE_TIME;
    }
    apply(now);win.updateRotation?.();
  });
  const controlOrigin=own.update;
  own.update=(now,...args)=>{if((allowedUntil&&now>=allowedUntil)||(control?.until&&now>=control.until))apply(now);return controlOrigin(now,...args);};
  win.rsLiveStream=own;
  win.rsSetLiveTest=(value,ok)=>{
    if(value===lastRemote&&ok===lastAuth)return;
    lastRemote=value;lastAuth=ok;
    control=value;authorized=ok===true;apply();
  };
  apply();
})(window);
