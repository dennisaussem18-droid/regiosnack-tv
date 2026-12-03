const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const code=html.match(/<script>\s*(\(\(\)=>\{const radio=document\.getElementById\('rs-radio'\),status=[\s\S]*?\}\)\(\);)\s*<\/script>/)[1];
test('Regie does not lock the real TV button while Silk needs a gesture',async()=>{
 const button={setAttribute(k,v){this[k]=v}},status={},radio={};
 let resumes=0, intervals=0, timeouts=0, ch;
 class AudioContext{
  state='suspended'; sampleRate=44100;
  resume(){resumes++; if(resumes>1){this.state='running';return Promise.resolve()}return new Promise(r=>{ch=r});}
  createBufferSource(){return {connect(){},start(){}}}
  createBuffer(){return {}}
 }
 const window={AudioContext};
 const elements={'rs-radio':radio,'rs-audio-status':status,'rs-voice-test':button};
 vm.runInNewContext(code,{document:{getElementById:id=>elements[id]},window,setInterval:()=>++intervals,clearInterval(){},setTimeout:()=>++timeouts,clearTimeout(){},fetch:()=>new Promise(()=>{})});
 window.rsSetBahnFromRegie(true);
 assert.equal(resumes,0); assert.match(status.textContent,/am TV freigeben/);
 button.onclick({isTrusted:true});
 assert.equal(resumes,1);
 button.onclick({isTrusted:true});
 await new Promise(setImmediate);
 assert.equal(button.textContent,'Bahn aus');
 assert.equal(button['aria-pressed'],'true');
 assert.equal(intervals,1);
 ch(); await new Promise(setImmediate); assert.equal(intervals,1);
 button.onclick({isTrusted:true});
 assert.equal(button.textContent,'Bahn aktivieren');
});
