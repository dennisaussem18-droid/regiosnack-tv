const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {normalize,slot}=require("../live-stream.js");
const src=fs.readFileSync(require.resolve('../wdr-private-tv.js'),'utf8');
function fixture(search){
 let now=Date.now();let observed,scriptLoads=0;const clicks={};
 const b={hidden:false,textContent:'',addEventListener(k,f){clicks[k]=f;},setAttribute(){}};
 const doc={baseURI:'https://example.test/tv/',getElementById:id=>id==="rs-wdr-local-status"?null:b,head:{append(){scriptLoads++;}},createElement:()=>({})};
 const own={setRemote(value,now,config){observed={value,now,config};},update(){}};
 const win={document:doc,location:{search},rsLiveStreamController:{attach:()=>own}};
 vm.runInNewContext(src,{window:win,URL,URLSearchParams,Date:{now:()=>now},Number,Promise,Math,String});
 return {win,clicks,b,now,peek:()=>observed,scripts:()=>scriptLoads,advance(n){now+=n;own.update(now);}};
}
const request=(f,kind='wdr-private')=>({on:true,kind,since:f.now,until:f.now+60*60*1000});
test('standard TV page stays blocked after remote command until explicit local consent',()=>{
 const f=fixture('');
 f.win.rsSetLiveTest(null,true);f.clicks.click({isTrusted:true});
 assert.equal(f.b.hidden,true);assert.equal(f.peek().value,null);
 f.win.rsSetLiveTest(request(f),true);
 assert.equal(f.b.hidden,false);assert.equal(f.win.rsWdrPrivateLocked,true);assert.equal(f.peek().value,null);assert.equal(f.scripts(),0);
});
test('normal page requires both TV sign-in and local approval; later stops on command',()=>{
 const f=fixture('');
 const r=request(f);
 f.win.rsSetLiveTest(r,false);f.clicks.click({isTrusted:true});
 assert.equal(f.peek().value,null);
 f.win.rsSetLiveTest(r,true);
 assert.equal(f.win.rsWdrPrivateLocked,true);
 f.clicks.click({isTrusted:true});
 assert.equal(f.win.rsWdrPrivateLocked,false);assert.equal(f.peek().config.loop,false);
 assert.match(f.peek().config.source,/^https:\/\/wdr-live\.ard-mcdn\.de\//);
 assert.equal(typeof f.peek().config.adapter,'function');
 assert.equal(f.peek().value.until,f.now+60*60*1000);
 f.win.rsSetLiveTest({on:false},true);assert.equal(f.peek().value,null);
 f.win.rsSetLiveTest({...r},true);assert.equal(f.peek().value,null);
});
test('scripted click leaves WDR off; existing demo remains same-origin',()=>{
 const f=fixture('');
 f.win.rsSetLiveTest(request(f),true);f.clicks.click({isTrusted:false});
 assert.equal(f.peek().value,null);
 f.win.rsSetLiveTest({...request(f,'demo'),source:'https://untrusted.test/'},true);
 assert.equal(f.peek().config.source,'https://example.test/tv/stream-test/test.mp4');
});
test('local key expires even while requested by Regie',()=>{
 const f=fixture('');
 f.win.rsSetLiveTest({...request(f),until:f.now+61*60*1000},true);f.clicks.click({isTrusted:true});f.advance(60*60*1000+1);
 assert.equal(f.win.rsWdrPrivateLocked,true);assert.equal(f.peek().value,null);
});
test('private WDR playback on Silk uses a low initial level and caps adaptive quality at 360p',async()=>{
 const f=fixture(''); const ev={}; let hls;
 class Hls {
   static Events={MANIFEST_PARSED:'manifest',ERROR:'error',AUDIO_TRACKS_UPDATED:'audio'};
   static isSupported(){return true;}
   constructor(config){this.config=config;this.levels=[{height:270},{height:360},{height:540},{height:720}];this.audioTracks=[{name:'Andere'},{name:'Deutsch'}];hls=this;}
   on(k,fn){ev[k]=fn;}
   loadSource(uri){this.uri=uri;}
   attachMedia(video){this.media=video;}
   destroy(){this.destroyed=true;}
 }
 Object.assign(f.win,{Hls,navigator:{userAgent:'Silk AFT'},setTimeout,clearTimeout});
 f.win.rsSetLiveTest(request(f),true);f.clicks.click({isTrusted:true});
 const video={addEventListener(){},removeEventListener(){},canPlayType(){return 'maybe';}};
 let ready=0;
 const {adapter,source}=f.peek().config;
 const dispose=adapter(video,source,()=>ready++,()=>assert.fail('unexpected fallback'));
 try{
   await new Promise(resolve=>setImmediate(resolve));
   ev.manifest();
   assert.equal(hls.config.startLevel,0);
   assert.equal(hls.config.liveSyncDurationCount,5);
   assert.equal(hls.autoLevelCapping,1);
   assert.equal(hls.audioTrack,1);
   assert.equal(hls.subtitleTrack,-1);
   assert.equal(video.src,undefined);
   assert.equal(ready,1);
 }finally{dispose();}
});

test('private WDR authorization lasts through the full ordinary December rotation and the next picture slot',()=>{
 const f=fixture('');
 f.win.rsSetLiveTest(request(f),true);
 f.clicks.click({isTrusted:true});
 const {config,value}=f.peek();
 const scheduled=normalize({...config,enabled:true,startsAt:new Date(value.since).toISOString(),endsAt:new Date(value.until).toISOString()});
 const normalDecemberSeconds=1560;
 assert.equal(slot(scheduled,f.now,normalDecemberSeconds).image,true);
 assert.deepEqual(slot(scheduled,f.now+10*60*1000,normalDecemberSeconds),{image:false,regularPhase:0});
 assert.deepEqual(slot(scheduled,f.now+36*60*1000-1,normalDecemberSeconds),{image:false,regularPhase:1559});
 assert.equal(slot(scheduled,f.now+36*60*1000,normalDecemberSeconds).image,true);
 assert.equal(slot(scheduled,f.now+46*60*1000,normalDecemberSeconds).image,false);
 assert.equal(slot(scheduled,f.now+60*60*1000,normalDecemberSeconds),null);
});
test('a later WDR request cannot inherit a prior local approval',()=>{
 const f=fixture('');
 f.win.rsSetLiveTest(request(f),true);f.clicks.click({isTrusted:true});
 assert.equal(f.win.rsWdrPrivateLocked,false);
 f.advance(1000);
 f.win.rsSetLiveTest({...request(f),since:f.now+1000},true);
 assert.equal(f.win.rsWdrPrivateLocked,true);
 assert.equal(f.peek().value,null);
});
