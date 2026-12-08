import {connect} from './firebase-client.mjs';
import {menu} from './menu.mjs';
import {euro,orderTotal,pickupTime,steps,statusLabel,berlinTimestamp,proposePickup,berlinInput} from './logic.mjs';
import {impressumUrl,privacyUrl} from './legal.mjs';
const $=id=>document.getElementById(id);
const make=(tag,label)=>Object.assign(document.createElement(tag),{textContent:label});
const show=(text,isError=false)=>{$('message').textContent=text;$('message').className='notice'+(isError?' error':'');};
const paths={until:'pickupV1/settings/acceptUntil',menu:'pickupV1/menu',orders:'pickupV1/orders',next:'pickupV1/settings/nextOpenAt'};
const legalReady=[impressumUrl,privacyUrl].every(x=>/^https:\/\//.test(x));
let c,stops=[],until=0,catalog={},online=false,connectedAccess=false,saving=false;
const ref=p=>c.db.ref(c.database,p);
const berlin=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function dateParts(t){return Object.fromEntries(berlin.formatToParts(t).filter(p=>p.type!=='literal').map(p=>[p.type,+p.value]));}
function localTodayHHMM(value,now=Date.now()){
  const m=/^(\d\d):(\d\d)$/.exec(value);if(!m)return NaN;
  const [h,min]=m.slice(1).map(Number), cur=dateParts(now);
  if(h>23||min>59)return NaN;
  const base=Date.UTC(cur.year,cur.month-1,cur.day,h,min);
  for(const off of [1,2]){const t=base-off*3600000, q=dateParts(t);if(q.year===cur.year&&q.month===cur.month&&q.day===cur.day&&q.hour===h&&q.minute===min)return t;}
  return NaN;
}
function updateButtons(){
  const open=until>Date.now();
  $('acceptState').textContent=open?'Offen bis '+pickupTime(until)+' Uhr.':'Online-Bestellungen sind pausiert.';
  $('activate').disabled=!online||!connectedAccess||saving||!legalReady||!Object.keys(catalog).length;
  $('pause').disabled=!online||!connectedAccess||saving||!open;
  $('editMenu').querySelectorAll('button').forEach(b=>b.disabled=open||!online||!connectedAccess);
}
function selector(){
  const previous=$('product').value;
  const keys=[...new Set([...menu.map(p=>p.id),...Object.keys(catalog)])];
  $('product').replaceChildren(new Option('Neues Produkt oder Menü erstellen','new'),...keys.map(id=>new Option((catalog[id]?.name||menu.find(m=>m.id===id)?.name||id)+(catalog[id]?' · im Shop':' · nicht im Shop'),id)));
  if(keys.includes(previous))$('product').value=previous;
  fillProduct();
}
function fillProduct(){
  const id=$('product').value, data=catalog[id]||menu.find(m=>m.id===id)||{};
  $('productName').value=data.name||'';$('category').value=data.category||'menues';
  $('description').value=data.description||'';$('allergens').value=data.allergens||'';
  $('price').value=data.price?(data.price/100).toFixed(2):'';
  $('discount').value=data.promoPrice?Math.round((1-data.promoPrice/data.price)*1000)/10:'';
  $('promo').value=data.promoUntil?berlinInput(data.promoUntil):'';$('verify').checked=false;
  $('remove').disabled=!catalog[id]; preview();
}
function preview(){
  const px=Math.round(100*Number($('price').value)), disc=Number($('discount').value);
  $('discountPreview').textContent=px>0&&disc>0?'Aktionspreis: '+euro(Math.round(px*(1-disc/100))/100):'';
}
$('product').onchange=fillProduct;$('price').oninput=preview;$('discount').oninput=preview;
$('productForm').onsubmit=async e=>{
  e.preventDefault();if(!connectedAccess||!online)return;
  const price=Math.round(100*Number($('price').value)), disc=Number($('discount').value);
  const p={name:$('productName').value.trim(),category:$('category').value,description:$('description').value.trim(),allergens:$('allergens').value.trim(),price};
  if(disc>0){const t=berlinTimestamp($('promo').value);p.promoPrice=Math.round(price*(1-disc/100));p.promoUntil=t;
    if(!Number.isFinite(t)||t<=Date.now()||t>Date.now()+31*86400000||p.promoPrice<=0||p.promoPrice>=price){show('Bitte gültigen Aktionspreis und Aktionsende innerhalb von 31 Tagen wählen.',true);return;}}
  const prev=$('product').value, id=prev==='new'?'menue-'+crypto.randomUUID():prev;
  try{await c.db.set(ref(paths.menu+'/'+id),p);$('product').value=id;fillProduct();show(p.name+' gespeichert.');}
  catch{show('Nicht gespeichert. Bitte Preis, Name und Pflichtangaben prüfen.',true);}
};
$('remove').onclick=async()=>{const id=$('product').value;if(!catalog[id])return;try{await c.db.remove(ref(paths.menu+'/'+id));show('Artikel aus dem Shop genommen.');}catch{show('Artikel konnte nicht entfernt werden.',true);}};
$('suggest').onclick=()=>{const [d,t]=proposePickup().split('T');$('nextDay').value=d;$('nextTime').value=t;};
$('setNext').onclick=async()=>{if(!connectedAccess||!online)return;
  const when=berlinTimestamp($('nextDay').value+'T'+$('nextTime').value);
  if(!Number.isFinite(when)||when<=Date.now()||when>Date.now()+31*86400000){show('Bitte eine künftige Abholzeit innerhalb von 31 Tagen wählen.',true);return;}
  try{await c.db.set(ref(paths.next),when);show('Nächste Abholzeit gespeichert.');}catch{show('Abholzeit wurde nicht gespeichert.',true);}
};
function renderOrders(snapshot){
  connectedAccess=true;
  const incoming=[],done=[];
  snapshot.forEach(child=>{
    const o=child.val(); const code=child.key;
    if(!o?.items||!steps[o.status])return;
    const e=make('article','');e.className='order';const head=make('div','');head.className='row';
    const st=make('span',statusLabel[o.status]);st.className='status';head.append(make('h3','Nr. '+code),st);
    const lines=make('ul','');Object.values(o.items).forEach(p=>lines.append(make('li',p.quantity+' × '+p.name)));
    const controls=make('div','');controls.className='admin-buttons';
    steps[o.status].forEach(next=>{const b=make('button',statusLabel[next]);b.type='button';b.className=next==='rejected'?'secondary':'';b.onclick=async()=>{b.disabled=true;try{await c.db.set(ref(paths.orders+'/'+code+'/status'),next);}catch{show('Status konnte nicht geändert werden.',true);b.disabled=false;}};controls.append(b);});
    e.append(head,make('p','Abholwunsch '+pickupTime(o.pickupAt)+' Uhr'),lines,make('p',euro(orderTotal(o.items)/100)+' · Zahlung vor Ort'),controls);
    (steps[o.status].length?incoming:done).unshift(e);
  });
  $('orders').replaceChildren(...(incoming.length?incoming:[make('p','Noch keine offenen Bestellungen.')]));
  $('history').replaceChildren(...(done.length?done:[make('p','Noch keine abgeschlossenen Bestellungen.')]));
  updateButtons();
}
$('open').addEventListener('submit',async e=>{
  e.preventDefault();if($('activate').disabled)return;
  const t=localTodayHHMM($('hours').value);
  if(!Number.isFinite(t)||t<Date.now()+16*60000||t>Date.now()+8*3600000){show('Bitte eine Abholzeit heute in 16 Minuten bis 8 Stunden wählen.',true);return;}
  saving=true;updateButtons();try{await c.db.set(ref(paths.until),t);show('Bestellungen sind bis '+pickupTime(t)+' Uhr möglich.');}catch{show('Bestellannahme wurde nicht geöffnet.',true);}finally{saving=false;updateButtons();}
});
$('pause').onclick=async()=>{try{await c.db.set(ref(paths.until),0);show('Bestellannahme pausiert. Offene Bestellungen bleiben sichtbar.');}catch{show('Pausieren nicht bestätigt. Bitte erneut versuchen.',true);}};
async function start(){
  try{
    c=await connect('staff');
    $('login').onclick=async()=>{try{await c.auth.signInWithPopup(c.account,new c.auth.GoogleAuthProvider());}catch{show('Anmeldung fehlgeschlagen. Bitte Pop-up erlauben und erneut versuchen.',true);}};
    $('logout').onclick=()=>c.auth.signOut(c.account);
    c.auth.onAuthStateChanged(c.account,async user=>{
      stops.forEach(stop=>stop());stops=[];connectedAccess=false;
      $('admin').hidden=true;$('orders').replaceChildren();$('history').replaceChildren();$('login').hidden=!!user;
      if(!user){show('Bitte mit deinem Betreiberkonto anmelden.');return;}
      const token=await user.getIdTokenResult().catch(()=>null);
      if(!token||!user.emailVerified||token.signInProvider!=='google.com'){
        await c.auth.signOut(c.account);show('Dieses Google-Konto darf keine Bestellungen sehen.',true);return;
      }
      $('admin').hidden=false;show(legalReady?'Angemeldet.':'Angemeldet. Freischaltung gesperrt: Impressum und Datenschutz fehlen.');
      stops.push(c.db.onValue(ref('.info/connected'),s=>{online=s.val()===true;updateButtons();}));
      stops.push(c.db.onValue(ref(paths.until),s=>{until=s.val()||0;updateButtons();}));
      stops.push(c.db.onValue(ref(paths.menu),s=>{catalog=s.val()||{};selector();}));
      stops.push(c.db.onValue(ref(paths.next),s=>{const t=s.val();$('nextState').textContent=t?'Gespeichert: '+new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',dateStyle:'medium',timeStyle:'short'}).format(t):'Noch keine nächste Abholzeit gespeichert.';}));
      stops.push(c.db.onValue(c.db.query(ref(paths.orders),c.db.orderByChild('createdAt'),c.db.limitToLast(150)),renderOrders,()=>{connectedAccess=false;updateButtons();show('Kein Zugriff auf die Bestellliste. Datenbankregeln und Anmeldung prüfen.',true);}));
    });
  }catch{show('Bestellsystem noch nicht verbunden. Es werden keine Bestellungen empfangen.',true);}
}
start();setInterval(updateButtons,10000);
