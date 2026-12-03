const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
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
 assert.equal(f.peek().value.until,f.now+20*60*1000);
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
 f.win.rsSetLiveTest(request(f),true);f.clicks.click({isTrusted:true});f.advance(20*60*1000+1);
 assert.equal(f.win.rsWdrPrivateLocked,true);assert.equal(f.peek().value,null);
});
