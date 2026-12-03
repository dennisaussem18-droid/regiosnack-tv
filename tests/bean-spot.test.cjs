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
