const assert=require("node:assert/strict");
const test=require("node:test");
const {newClock,blocked,MIN_MS,MAX_MS}=require("../bean-spot.js");
test("appearance has a random 8 to 18 minute delay, not every rotation",()=>{
 const now=1234;
 const min=newClock(now,()=>0);
 assert.equal(min.next(),now+MIN_MS);
 assert.equal(min.ready(now+MIN_MS-1,false),false);
 assert.equal(min.ready(now+MIN_MS,false),true);
 assert.equal(newClock(now,()=>1).next(),now+MAX_MS);
 min.later(now+MIN_MS+6400);
 assert.equal(min.next(),now+2*MIN_MS+6400);
});
test("due appearance waits until ordinary screen time is available",()=>{
 const normal={mode:"menu",remoteMode:"auto"};
 assert.equal(blocked(normal),false);
 for(const flag of ["wheel","stream","blank","hidden","overlay","reduced"]){
  assert.equal(blocked({...normal,[flag]:true}),true,flag);
 }
 for(const mode of ["reviews","advent","elfad","camera","testLiveAudio"])assert.equal(blocked({...normal,mode}),true);
 assert.equal(blocked({...normal,remoteMode:"menu"}),true);
 const clock=newClock(0,()=>0);
 assert.equal(clock.ready(MIN_MS,true),false);
 assert.equal(clock.ready(MIN_MS+5000,false),true);
});
test("an appearance is a transparent overlay and leaves normal TV mode untouched",()=>{
 const {attach}=require("../bean-spot.js");
 const realNow=Date.now;
 let now=100; Date.now=()=>now;
 try {
  const face={complete:true,naturalWidth:512};
  const layer={hidden:true,querySelector:()=>face};
  let check,done;
  const doc={hidden:false,getElementById:(id)=>id==="rs-bean-spot"?layer:null};
  const tv={document:doc,location:{search:""},rsActualMode:"menu",rsRemoteMode:"auto",
   setInterval(fn){check=fn},setTimeout(fn,ms){assert.equal(ms,10000);done=fn;return 1},
   clearTimeout(){done=null}};
  attach(tv); now+=MAX_MS;check();
  assert.equal(layer.hidden,false);
  tv.rsActualMode="coffee";check();assert.equal(layer.hidden,false);
  done();assert.equal(layer.hidden,true);
  assert.equal(tv.rsActualMode,"coffee");
  now+=MAX_MS;check();assert.equal(layer.hidden,false);
  tv.rsActualMode="reviews";check();assert.equal(layer.hidden,true);
 } finally { Date.now=realNow }
});
test("Regie requests one non-repeating appearance on an ordinary pinned page",()=>{
 const {attach}=require("../bean-spot.js");
 const realNow=Date.now;
 let now=100; Date.now=()=>now;
 try {
  const face={complete:true,naturalWidth:512},layer={hidden:true,querySelector:()=>face};
  let check,done;
  const document={hidden:false,getElementById:(id)=>id==="rs-bean-spot"?layer:null};
  const tv={document,location:{search:""},rsActualMode:"reviews",rsRemoteBlank:true,rsRemoteMode:"auto",rsBeanRun:100,
   setInterval(fn){check=fn},setTimeout(fn){done=fn;return 1},clearTimeout(){done=null}};
  attach(tv);check();assert.equal(layer.hidden,true);
  tv.rsRemoteBlank=false;tv.rsActualMode="testLiveAudio";tv.rsLiveStream={state:()=>"audio"};tv.rsRemoteMode="menu";check();assert.equal(layer.hidden,false);
  check();assert.equal(layer.hidden,false);
  done();check();assert.equal(layer.hidden,true);
  now=60000;tv.rsBeanRun=200;check();assert.equal(layer.hidden,true);
  tv.rsServerTimeOffset=90000;tv.rsBeanRun=now+90000;check();assert.equal(layer.hidden,false);assert.equal(tv.rsBeanStarted,tv.rsBeanRun);
  tv.rsRemoteBlank=true;check();assert.equal(layer.hidden,true);
 } finally { Date.now=realNow }
});
test("RegioBean uses each of the 14 sign texts before repeating and avoids repeats across rounds",()=>{
 const {newSigns}=require("../bean-spot.js");
 const pick=newSigns(()=>.999);
 const first=Array.from({length:14},()=>pick());
 assert.equal(new Set(first.map(x=>x.i)).size,14);
 assert.notEqual(pick().i,first.at(-1).i);
 assert.notEqual(newSigns(()=>0,0)().i,0);
});
test("the sign is populated before the animation appears",()=>{
 const {attach}=require("../bean-spot.js");
 const top={},bottom={};
 const layer={get hidden(){return true},set hidden(value){if(!value){assert.ok(top.textContent);assert.ok(bottom.textContent)}},querySelector:()=>({complete:true,naturalWidth:512}),setAttribute(){}};
 attach({document:{getElementById:id=>({'rs-bean-spot':layer,'rs-bean-sign-top':top,'rs-bean-sign-bottom':bottom})[id]},location:{search:"?preview=bean"},setTimeout(){}});
});
