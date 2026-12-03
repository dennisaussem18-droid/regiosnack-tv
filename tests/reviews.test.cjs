const test=require("node:test");
const assert=require("node:assert/strict");
const {SLOT_SECONDS,clean,cardIndex,manualSecond}=require("../reviews.js");
const {normalize,slot}=require("../live-stream.js");
test("review slot is two minutes, balanced across verified cards",()=>{
 assert.equal(SLOT_SECONDS,120);
 assert.equal(cardIndex(0,2),0);
 assert.equal(cardIndex(59,2),0);
 assert.equal(cardIndex(60,2),1);
 assert.equal(cardIndex(119,2),1);
 assert.deepEqual([...new Set(Array.from({length:120},(_,i)=>cardIndex(i,7)))],[0,1,2,3,4,5,6]);
});
test("no placeholders become real reviews",()=>{
 assert.deepEqual(clean([]),[]);
 assert.equal(clean([{stars:5,detail:"Essen 5/5"}])[0].detail,"Essen 5/5");
 assert.deepEqual(clean([{quote:"missing stars"}, {stars:4,quote:""}]),[]);
 assert.deepEqual(clean([{stars:4,quote:"  Beleg  ",by:" G. "}]),[{stars:4,quote:"Beleg",detail:"",by:"G."}]);
});
test("review slot extends the ordinary rotation without interrupting WDR sound",()=>{
 const cfg=normalize({enabled:true,continuous:true,source:"https://example.test/stream",startsAt:"2026-12-03T08:00:00Z"});
 for (const base of [1140,1560]) {
  const ordinary=base+SLOT_SECONDS;
  assert.equal(slot(cfg,cfg.start+(600+base)*1000,ordinary).regularPhase,base);
  assert.equal(slot(cfg,cfg.start+(600+ordinary-1)*1000,ordinary).regularPhase,ordinary-1);
  assert.equal(slot(cfg,cfg.start+(600+ordinary)*1000,ordinary).image,true);
 }
});

test("Regie override starts immediately and ends after exactly 120 seconds",()=>{
 const now=Date.UTC(2026,11,3,11,0,0),run={since:now};
 assert.equal(manualSecond(run,now-1),null);
 assert.equal(manualSecond(run,now),0);
 assert.equal(manualSecond(run,now+119999),119);
 assert.equal(manualSecond(run,now+120000),null);
 assert.equal(manualSecond(null,now),null);
 assert.equal(manualSecond({since:String(now)},now),null);
});
