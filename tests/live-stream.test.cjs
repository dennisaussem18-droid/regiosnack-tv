const test=require('node:test');
const assert=require('node:assert/strict');
const {normalize,slot,attach,PICTURE_SECONDS}=require('../live-stream.js');
const raw={enabled:true,source:'https://example.test/authorized.mp4',startsAt:'2026-12-12T10:00:00+01:00',endsAt:'2026-12-16T21:45:00+01:00'};
const cfg=normalize(raw);
test('fail closed without enabled, valid authorized source and date window',()=>{
 for (const patch of [{enabled:false},{source:''},{source:'http://example.test/video'},{source:'https://alice:secret@example.test/video'},{startsAt:'?'},{endsAt:raw.startsAt}]){
   assert.equal(normalize({...raw,...patch}).enabled,false);
 }
 for(const time of [cfg.start-1,cfg.end,cfg.end+1])assert.equal(slot(cfg,time,1560),null);
});
test('10 minutes of picture replay after each unchanged full rotation',()=>{
 assert.equal(PICTURE_SECONDS,600);
 for(const main of [1140,1560]){
   assert.deepEqual(slot(cfg,cfg.start,main),{image:true,regularPhase:0});
   assert.equal(slot(cfg,cfg.start+599999,main).image,true);
   assert.deepEqual(slot(cfg,cfg.start+600000,main),{image:false,regularPhase:0});
   assert.equal(slot(cfg,cfg.start+(main+600)*1000-1,main).regularPhase,main-1);
   assert.equal(slot(cfg,cfg.start+(main+600)*1000,main).image,true);
 }
});
function el(){
 const object={muted:false,hidden:false,paused:true,attrs:new Set(),listeners:{},classList:{toggle(name,f){if(name==="rs-live-visible")object.visible=f;}}};
 return Object.assign(object,{
   addEventListener(type,fn){object.listeners[type]=fn;},
   pause(){object.paused=true;object.listeners.pause?.();},
   play(){object.plays=(object.plays||0)+1;object.paused=false;object.listeners.play?.();return Promise.resolve();},
   removeAttribute(key){delete object[key];},
   load(){object.loaded=true;}
 });
}
function fixture(query=''){
 const ids=Object.fromEntries(['panel','video','unlock','title','radio'].map(s=>['rs-live-'+s,el()]));
 ids['rs-radio']=ids['rs-live-radio'];
 return {location:{search:query},document:{getElementById(id){return ids[id];}},ids};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('same decoder keeps playing during ordinary slides; announcements win',async()=>{
 const win=fixture(); const instance=attach(win,raw);
 const v=win.ids['rs-live-video'],r=win.ids['rs-radio'],p=win.ids['rs-live-panel'];
 await r.play();
 instance.update(cfg.start,1560,false,false);await settle();
 assert.equal(v.plays,1); assert.equal(p.visible,true);assert.equal(r.paused,true);
 assert.equal(instance.update(cfg.start+600000,1560,false,false),0);
 assert.equal(p.visible,false);assert.equal(v.paused,false);assert.equal(v.plays,1);
 instance.duck('train',true);instance.duck('remote',true);
 instance.duck('train',false);assert.equal(v.muted,true);
 instance.duck('remote',false);assert.equal(v.muted,false);
 instance.update(cfg.end,1560,false,false);await settle();
 assert.equal(v.paused,true);assert.equal(v.src,undefined);assert.equal(r.paused,false);
});
test('preview never loads media, forced pictures suppress only video, blank stops both',async()=>{
 assert.equal(attach(fixture('?monitor'),raw),null);
 assert.equal(attach(fixture('?preview=menu'),raw),null);
 const win=fixture(),i=attach(win,raw),v=win.ids['rs-live-video'];
 i.update(cfg.start,1560,true,false);await settle();
 assert.equal(i.imageVisible(),false);assert.equal(v.paused,false);
 i.update(cfg.start+1000,1560,false,true);assert.equal(v.paused,true);
});
test('autoplay failure offers button without blacking out normal slides',async()=>{
 const win=fixture(),i=attach(win,raw),v=win.ids['rs-live-video'],b=win.ids['rs-live-unlock'];
 const ordinary=v.play;v.play=()=>Promise.reject(Object.assign(new Error(),{name:'NotAllowedError'}));
 i.update(cfg.start,1560,false,false);await settle();
 assert.equal(b.hidden,false);assert.equal(i.imageVisible(),false);
 v.play=ordinary;b.listeners.click();await settle();
 assert.equal(b.hidden,true);assert.equal(i.imageVisible(),true);
});
test('remote test defaults to off, can be switched on/off, and expires',async()=>{
 const win=fixture();const i=attach(win,{remote:true,source:raw.source,title:'TEST'});
 const v=win.ids['rs-live-video'],r=win.ids['rs-radio'];
 assert.equal(i.update(cfg.start,1560,false,false),null);
 assert.equal(i.state(),'off');assert.equal(v.src,undefined);
 await r.play();
 i.setRemote({on:true,since:cfg.start,until:cfg.start+3600000,source:'https://untrusted.test/replacement.mp4'},cfg.start);
 i.update(cfg.start,1560,false,false);await settle();
 assert.equal(i.imageVisible(),true);assert.equal(v.src,raw.source);assert.equal(i.state(),'picture');
 i.update(cfg.start+600000,1560,false,false);
 assert.equal(i.imageVisible(),false);assert.equal(i.state(),'audio');assert.equal(v.paused,false);
 i.update(cfg.start+2160000,1560,false,false);
 assert.equal(i.state(),'picture');assert.equal(v.plays,1);assert.equal(v.src,raw.source);
 i.setRemote({on:false},cfg.start+2160000);await settle();
 assert.equal(v.src,undefined);assert.equal(v.paused,true);assert.equal(i.state(),'off');assert.equal(r.paused,false);
});
test('remote schedule rejects expired or malformed controls and caps runtime',async()=>{
 const win=fixture();const i=attach(win,{remote:true,source:raw.source});const v=win.ids['rs-live-video'];
 for(const control of [{on:true,since:cfg.start-1000,until:cfg.start},{on:true,since:cfg.start+20000,until:cfg.start+3600000},{on:true,since:0,until:cfg.start+3600000},{on:true,since:cfg.start,until:Infinity}]){
  i.setRemote(control,cfg.start);i.update(cfg.start,1560,false,false);assert.equal(v.src,undefined);
 }
 i.setRemote({on:true,since:cfg.start,until:cfg.start+2*3600000},cfg.start);
 i.update(cfg.start,1560,false,false);await settle();assert.equal(v.paused,false);
 i.update(cfg.start+3600000,1560,false,false);assert.equal(v.paused,true);
});

test('private picture stays in the left pane through repeated buffering and does not interrupt the 10-minute rotation',async()=>{
 const win=fixture();const i=attach(win,{remote:true,source:raw.source});
 const v=win.ids['rs-live-video'],p=win.ids['rs-live-panel'];
 i.setRemote({on:true,since:cfg.start,until:cfg.start+1200000},cfg.start,{source:raw.source,holdPicture:true});
 i.update(cfg.start,1560,false,false);await settle();
 for(let n=1;n<5;n++){
   v.listeners.waiting();
   i.update(cfg.start+n*1000,1560,false,false);
   assert.equal(i.state(),'loading');
   assert.equal(i.imageVisible(),false);
   assert.equal(i.pictureReserved(),true);
   assert.equal(p.visible,true);
   v.listeners.playing();
   assert.equal(i.state(),'picture');
 }
 assert.equal(v.plays,1);
 i.update(cfg.start+600000,1560,false,false);
 assert.equal(p.visible,false);
 assert.equal(i.pictureReserved(),false);
 assert.equal(v.paused,false);
 i.setRemote(null,cfg.start+601000);
 assert.equal(v.src,undefined);
});

test('trusted continuous playback preserves one media session until switched off',async()=>{
 const win=fixture();const i=attach(win,{remote:true,source:raw.source});
 const v=win.ids['rs-live-video'];
 i.setRemote({on:true,since:cfg.start},cfg.start,{source:raw.source,holdPicture:true,continuous:true});
 i.update(cfg.start,1560,false,false);await settle();
 assert.equal(i.state(),'picture');
 i.update(cfg.start+600000,1560,false,false);assert.equal(i.state(),'audio');
 i.update(cfg.start+2160000,1560,false,false);assert.equal(i.state(),'picture');
 i.update(cfg.start+4320000,1560,false,false);assert.equal(i.state(),'picture');
 assert.equal(v.plays,1);
 i.setRemote({on:false},cfg.start+4320000);assert.equal(v.src,undefined);
});
