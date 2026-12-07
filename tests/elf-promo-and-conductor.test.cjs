const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
test('the train sign shows destination, platform and an explicit arrival estimate',()=>{
 const mod={exports:{}};
 const block=[...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('function sign(t,demo=false)'))[1];
 new Function('module',block)(mod);
 assert.deepEqual(mod.exports.sign({line:'RE 9',to:'Aachen Hbf',platform:'4',ms:179000}),['RE 9 nach Aachen Hbf','Gleis 4','Ankunft in ca. 3 Minuten']);
 assert.deepEqual(mod.exports.sign({line:'RB 20',to:'Düren',ms:45000}),['RB 20 nach Düren','','Ankunft in ca. 1 Minute']);
 assert.deepEqual(mod.exports.sign({kind:'platform',line:'RB 20',to:'Düren',platform:'3'}),['','Jetzt Gleis 3','RB 20 nach Düren']);
});
test('elf promo lasts one minute, preserves the underlying mode and respects priority',()=>{
 const fn=src.slice(src.indexOf('function updateRotation()'),src.indexOf('setInterval(updateRotation,1000);'));
 const create=new Function('window','Date','document',"let previousMode='',adLastDay=0,preview=null;const adDay=()=>7,adPlay=()=>{},adStop=()=>{},menuPanel={classList:{toggle(){}}};"+fn+";return updateRotation;");
 let now=0,phase=0,shown,picture=false;
 const w={rsElfAd:on=>shown=on,rsLiveStream:{update:()=>phase,pictureReserved:()=>picture,state:()=>null,imageVisible:()=>picture},rsRemoteMode:'auto'};
 const run=create(w,{now:()=>now},{getElementById:()=>null});
 function check(p,at,expected,other){phase=p;now=at;run();assert.equal(shown,expected);assert.equal(w.rsActualMode,other);}
 const base=1796659200000;
 check(539,base-1000,false,'advent');check(540,base,true,'menu');check(599,base+59000,true,'menu');check(600,base+60000,false,'menu');check(720,base+180000,false,'wunder');
 w.rsRemoteMode='weather';w.rsElfAdAt=base+180000;check(720,base+180000,true,'weather');check(779,base+239999,true,'weather');check(780,base+240000,false,'weather');
 w.rsRemoteMode='auto';w.rsElfAdAt=base-30000;check(570,base+30000,false,'menu');
 w.rsRemoteBlank=true;w.rsElfAdAt=base;check(550,base+10000,false,'menu');
 w.rsRemoteBlank=false;picture=true;check(550,base+10000,false,'testLivePicture');
});
