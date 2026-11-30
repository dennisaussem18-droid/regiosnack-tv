const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {initializeApp}=require('firebase-admin/app');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
initializeApp();
const db=getFirestore(),menu=require('./menu.json');
const opts={region:'europe-west1'};
function staff(req){if(req.auth?.token.staff!==true)throw new HttpsError('permission-denied','Mitarbeiterzugang erforderlich');}
exports.createTestOrder=onCall(opts,async req=>{
 if(!req.auth)throw new HttpsError('unauthenticated','Anmeldung erforderlich');
 const d=req.data||{},name=String(d.name||'').trim(),pickup=String(d.pickup||'').trim();
 if(!name||name.length>80||!pickup||pickup.length>80||!Array.isArray(d.items)||!d.items.length||d.items.length>50)throw new HttpsError('invalid-argument','Ungültige Bestellung');
 const seen=new Set();const items=d.items.map(i=>{const p=menu.find(p=>p.id===i.id);if(!p||seen.has(i.id)||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>20)throw new HttpsError('invalid-argument','Ungültiger Artikel');seen.add(i.id);return {...p,quantity:i.quantity};});
 const totalCents=items.reduce((s,i)=>s+i.price*i.quantity,0);
 const ref=db.collection('testOrders').doc();
 await ref.create({uid:req.auth.uid,name,pickup,items,totalCents,notes:String(d.notes||'').slice(0,300),status:'Neu',payment:'TEST – unbezahlt',createdAt:FieldValue.serverTimestamp()});
 return {id:ref.id,totalCents};
});
exports.updateTestOrder=onCall(opts,async req=>{
 staff(req);const {id,status}=req.data||{};
 if(typeof id!=='string'||!/^[a-zA-Z0-9]{20}$/.test(id))throw new HttpsError('invalid-argument','Ungültige ID');
 const next={Neu:['Angenommen','Abgelehnt'],Angenommen:['Abholbereit','Abgelehnt'],Abholbereit:['Abgeholt']};
 const ref=db.collection('testOrders').doc(id);
 await db.runTransaction(async tx=>{const snap=await tx.get(ref);if(!snap.exists||!next[snap.data().status]?.includes(status))throw new HttpsError('failed-precondition','Ungültiger Statuswechsel');tx.update(ref,{status,updatedAt:FieldValue.serverTimestamp()});});
 return {ok:true};
});