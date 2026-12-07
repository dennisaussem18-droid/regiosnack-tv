const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
test('the TV subscribes after restoring its TV login and opening the TV link does not sign Regie out',()=>{
 const s=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const block=s.slice(s.indexOf('let stopControl;'),s.indexOf('</script>',s.indexOf('let stopControl;')));
 let event,reads=0,stops=0,render=0,offerResets=0;
 const login={style:{}},tvAuth={};
 vm.runInNewContext(block,{onAuthStateChanged:(_,fn)=>event=fn,tvAuth,tvUid:'TV',receivePct(value){assert.equal(value,null);offerResets++;},window:{},location:{search:''},URLSearchParams,updateRotation:()=>render++,login,control:{},applyControl(){},onValue(){reads++;return ()=>stops++;}});
 event(null);assert.equal(reads,0);assert.equal(login.style.display,'block');
 event({uid:'REGIE'});assert.equal(reads,0);assert.equal(render,2);
 event({uid:'TV'});assert.equal(reads,1);assert.equal(login.style.display,'none');
 event(null);assert.equal(stops,1);assert.equal(login.style.display,'block');
 event({uid:'TV'});assert.equal(reads,2);assert.equal(offerResets,5);
});
