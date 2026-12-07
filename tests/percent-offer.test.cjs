const test=require('node:test');
const assert=require('node:assert/strict');
const {phase,label,attach,SHOW_MS,CYCLE_MS}=require('../percent-offer.js');
const started=Date.parse('2026-12-07T12:00:00+01:00');
const offer={product:'Belegte Brötchen',percent:10,from:'15:00',started};

test('a minute on, three minutes off, then repeat; ends at Berlin midnight',()=>{
  for(const [delta,want] of [[-1,null],[0,0],[SHOW_MS-1,SHOW_MS-1],[SHOW_MS,SHOW_MS],[CYCLE_MS-1,CYCLE_MS-1],[CYCLE_MS,0],[CYCLE_MS*2,0]])
    assert.equal(phase(offer,started+delta),want);
  assert.equal(phase(offer,Date.parse('2026-12-08T00:00:00+01:00')),null);
  const summer={...offer,started:Date.parse('2026-07-07T23:59:30+02:00')};
  assert.equal(phase(summer,Date.parse('2026-07-08T00:00:00+02:00')),null);
});

test('rejects invalid data and formats the announcement',()=>{
  for(const p of [{percent:0},{percent:101},{percent:10.5},{product:''},{started:NaN},{from:'24:00'}])
    assert.equal(phase({...offer,...p},started),null);
  assert.equal(label('15:00'),'Ab 15 Uhr');
  assert.equal(label('15:30'),'Ab 15:30 Uhr');
  assert.equal(label(''),'Jetzt');
});

test('shows the sign, pauses for priority overlays, and turns off immediately',()=>{
  const texts={};
  const box={hidden:true,querySelector:k=>texts[k]??={},classList:{toggle(){}}};
  const bean={hidden:true};
  const nodes={'rs-percent-bean':box,'rs-bean-spot':bean};
  const w={document:{getElementById:k=>nodes[k]},location:{search:''},
    setInterval(fn){this.tick=fn},rsServerTimeOffset:started-Date.now()+500};
  const receive=attach(w);
  receive(offer);
  assert.equal(box.hidden,false);
  assert.equal(texts['[data-pct-time]'].textContent,'Ab 15 Uhr');
  assert.equal(texts['[data-pct-product]'].textContent,'Belegte Brötchen');
  assert.equal(texts['[data-pct-value]'].textContent,'10 % günstiger');
  w.rsRemoteBlank=true;w.tick();assert.equal(box.hidden,true);
  w.rsRemoteBlank=false;w.tick();assert.equal(box.hidden,false);
  w.rsOtherOverlayActive=true;w.tick();assert.equal(box.hidden,true);
  w.rsOtherOverlayActive=false;bean.hidden=false;w.tick();assert.equal(box.hidden,true);
  bean.hidden=true;w.tick();assert.equal(box.hidden,false);
  receive(null);assert.equal(box.hidden,true);
});
