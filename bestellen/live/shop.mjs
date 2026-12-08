import {connect} from './firebase-client.mjs';
import {menu} from './menu.mjs';
import {euro,pickupTime,choices,lineItems,total,createCode,statusLabel} from './logic.mjs';
import {impressumUrl,privacyUrl} from './legal.mjs';
const $=id=>document.getElementById(id);
const make=(tag,label)=>Object.assign(document.createElement(tag),{textContent:label});
const cats={burger:'Burger',pommes:'Wurst & Pommes',broetchen:'Belegte Brötchen',crepes:'Crêpes',heiss:'Heiße Getränke',kalt:'Kalte Getränke'};
const state={menu:{},until:0,timer:null,cart:{},busy:false,filter:'all',sawMenu:false,online:false,offset:0};
let conn, receiptStop, pending;
const maximum=30;
const fromStorage=()=>{try{return JSON.parse(localStorage.getItem('rs.pickup.receipt.1'));}catch{return null;}};
const saveReceipt=x=>{try{localStorage.setItem('rs.pickup.receipt.1',JSON.stringify(x));}catch{}};
const now=()=>Date.now()+state.offset;
const options=()=>choices(state.until,now());
function prepLink(url,label){if(!url||!/^https:\/\//.test(url))return;const a=make('a',label);a.href=url;$('legal').append(a,document.createTextNode('  '));}
prepLink(impressumUrl,'Impressum');prepLink(privacyUrl,'Datenschutz');
const legalReady=$('legal').querySelectorAll('a').length===2;
const visible=p=>typeof state.menu[p.id]==='string';
function qty(p,change=0){
  if(!change)return state.cart[p.id]||0;
  if(state.busy||!visible(p))return;
  if(change>0&&Object.values(state.cart).reduce((a,b)=>a+b,0)>=maximum)return;
  const n=Math.max(0,Math.min(5,qty(p)+change));if(n)state.cart[p.id]=n;else delete state.cart[p.id];
  pending=null;renderMenu();renderCart();
}
function renderFilters(){
  const productCats=new Set(menu.filter(visible).map(p=>p.category));
  const controls=[['all','Alles'],...Object.entries(cats).filter(([id])=>productCats.has(id))];
  if(!controls.some(([id])=>id===state.filter))state.filter='all';
  $('filters').replaceChildren(...controls.map(([id,label])=>{let b=make('button',label);b.type='button';b.className='secondary';b.setAttribute('aria-pressed',String(state.filter===id));b.onclick=()=>{state.filter=id;renderFilters();renderMenu();};return b;}));
}
function renderMenu(){
  const products=menu.filter(p=>visible(p)&&(state.filter==='all'||state.filter===p.category));
  $('menu').replaceChildren(...products.map(p=>{
    const article=make('article','');article.className='card';
    if(p.image){const img=make('img','');img.src='../'+p.image;img.alt='';img.loading='lazy';img.onerror=()=>img.remove();article.append(img);}
    const desc=make('p',p.description); desc.className='muted small';
    const allergen=make('p','Allergene / Hinweise: '+state.menu[p.id]);allergen.className='small';
    const b=make('button',qty(p)?'Hinzufügen ('+qty(p)+')':'Hinzufügen');b.type='button';b.disabled=state.busy||qty(p)>=5;b.setAttribute('aria-label',p.name+' hinzufügen');b.onclick=()=>qty(p,1);
    article.append(make('h3',p.name),desc,allergen,make('p',euro(p.price/100)),b);return article;
  }));
  if(!products.length)$('menu').append(make('p',state.sawMenu?'Aktuell keine Artikel freigegeben.':'Noch keine Speisekarte verfügbar.'));
}
function renderCart(){
  const lines=lineItems(menu,state.cart);
  $('cart').replaceChildren(...lines.map(p=>{
    const line=make('div','');line.className='row';const c=make('div','');c.className='controls';
    const minus=make('button','−');minus.type='button';minus.className='secondary';minus.disabled=state.busy;minus.setAttribute('aria-label',p.name+' reduzieren');minus.onclick=()=>qty(p,-1);
    c.append(minus,make('strong',euro(p.price*p.quantity/100)));line.append(make('p',p.quantity+' × '+p.name),c);return line;
  }));
  if(!lines.length)$('cart').append(make('p','Dein Warenkorb ist noch leer.'));
  $('total').textContent=euro(total(menu,state.cart)/100);
  $('quick').hidden=!lines.length;$('quick').textContent='Warenkorb · '+$('total').textContent;
  updateTime();
}
function updateTime(){
  const timeOptions=state.online&&legalReady?options():[];
  const p=$('pickup'),old=p.value;
  const nodes=timeOptions.map(o=>{const node=new Option(pickupTime(o.at)+' Uhr',String(o.min));node.dataset.at=o.at;return node;});
  if(!nodes.length)nodes.push(new Option('Derzeit keine Abholung',''));
  p.replaceChildren(...nodes);if(nodes.some(n=>n.value===old))p.value=old;
  p.disabled=state.busy||!timeOptions.length;
  $('submit').disabled=state.busy||!timeOptions.length||!Object.keys(state.cart).length;
  $('availability').textContent=!state.online?'Online-Bestellungen sind gerade nicht erreichbar.':!timeOptions.length?'Online-Bestellungen pausieren gerade.':!Object.keys(state.menu).length?'Gerade keine Artikel verfügbar.':'Jetzt zur Abholung bestellen · Zahlung am Truck';
}
function renderReceipt(code,o){
  $('receipt').hidden=false;$('number').textContent=code;
  $('receiptText').textContent='Gewünschte Abholung: '+pickupTime(o.pickupAt)+' Uhr · '+euro(total(menu,o.items)/100)+' vor Ort';
  $('receiptStatus').textContent='Status: '+(statusLabel[o.status]||'Eingegangen');
}
function follow(code,o){
  renderReceipt(code,o);saveReceipt({code,o});if(receiptStop)receiptStop();
  receiptStop=conn.db.onValue(conn.db.ref(conn.database,'pickupV1/orders/'+code),s=>{if(s.exists()){renderReceipt(code,s.val());saveReceipt({code,o:s.val()});}},()=>{});
}
$('pickup').addEventListener('change',()=>{pending=null;});
$('checkout').addEventListener('submit',async e=>{
  e.preventDefault();if(!conn||$('submit').disabled)return;
  const selected=$('pickup').selectedOptions[0]; const choice={min:Number(selected?.value),at:Number(selected?.dataset.at)};if(!choice.min||!choice.at)return;
  const fingerprint=JSON.stringify([choice.min,state.cart]);
  if(!pending||pending.fingerprint!==fingerprint)pending={fingerprint,code:createCode(),items:{...state.cart},pickupAt:choice.at};
  const p=pending;
  state.busy=true;$('failure').textContent='';renderMenu();renderCart();
  try{
    if(!conn.account.currentUser)await conn.auth.signInAnonymously(conn.account);
    const u=conn.account.currentUser;
    if(!u||!u.isAnonymous)throw Error('Kundensitzung bitte in einem separaten Browser-Tab ohne Betreiber-Anmeldung öffnen.');
    const ref=conn.db.ref(conn.database,'pickupV1/orders/'+p.code);
    const order={owner:u.uid,items:p.items,pickupAt:p.pickupAt,createdAt:conn.db.serverTimestamp(),status:'new'};
    let result;
    try{await conn.db.set(ref,order);result={...order,createdAt:now()};}
    catch(error){const existing=await conn.db.get(ref).catch(()=>null);if(existing?.exists()&&existing.val().owner===u.uid&&JSON.stringify(existing.val().items,Object.keys(p.items).sort())===JSON.stringify(p.items,Object.keys(p.items).sort())&&existing.val().pickupAt===p.pickupAt){result=existing.val();}else throw error;}
    follow(p.code,result);pending=null;state.cart={};$('receipt').scrollIntoView({block:'start'});
  }catch(error){$('failure').textContent=error.message?.startsWith('Kundensitzung')?error.message:'Nicht bestätigt. Bitte hier erneut versuchen, ohne den Warenkorb zu ändern. Falls es weiter nicht klappt, bestell direkt am Truck.';}
  finally{state.busy=false;renderMenu();renderCart();}
});
async function start(){
  try{
    conn=await connect();
    await conn.auth.setPersistence(conn.account,conn.auth.browserLocalPersistence);
    await conn.account.authStateReady();
    const r=p=>conn.db.ref(conn.database,p);
    conn.db.onValue(r('.info/connected'),s=>{state.online=s.val()===true;updateTime();});
    conn.db.onValue(r('.info/serverTimeOffset'),s=>{state.offset=Number(s.val())||0;});
    conn.db.onValue(r('pickupV1/settings/acceptUntil'),s=>{state.until=s.val();updateTime();},()=>{state.until=0;updateTime();});
    conn.db.onValue(r('pickupV1/menu'),s=>{state.menu=s.val()||{};state.sawMenu=true;for(const id of Object.keys(state.cart))if(!state.menu[id])delete state.cart[id];renderFilters();renderMenu();renderCart();});
    const old=fromStorage();if(old&&/^[0-9]{6}$/.test(old.code)&&old.o?.owner===conn.account.currentUser?.uid&&old.o.createdAt>Date.now()-86400000)follow(old.code,old.o);
    setInterval(updateTime,20000);
  }catch{$('availability').textContent='Online-Bestellungen sind noch nicht freigeschaltet.';$('menu').textContent='Der Testshop und die Speisekarte am Truck bleiben unverändert.';}
}
renderCart();start();
