export const steps = Object.freeze({new:['accepted','rejected'],accepted:['ready','rejected'],ready:['collected'],collected:[],rejected:[]});
export const statusLabel = {new:'Eingegangen',accepted:'Angenommen',ready:'Abholbereit',collected:'Abgeholt',rejected:'Nicht angenommen'};
export const euro = new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format;
export const pickupTime = new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit'}).format;
export function isOpen(until, now=Date.now()){return typeof until==='number' && until >= now+15*60_000;}
export function choices(until, now=Date.now()){
  return [15,30,45].map(min=>({min,at:now+min*60_000})).filter(o=>o.at<=until-5000);
}
export function lineItems(menu,items) {
  return menu.filter(p=>Object.hasOwn(items,p.id)).map(p=>({...p,quantity:items[p.id]}));
}
export function total(menu,items){return lineItems(menu,items).reduce((n,p)=>n+p.price*p.quantity,0);}
export function createCode(value=crypto.getRandomValues(new Uint32Array(1))[0]){
  return String(100000+(value%900000));
}
export function currentPrice(p, now=Date.now()){return p.promoUntil>now && Number.isInteger(p.promoPrice) ? p.promoPrice : p.price;}
export function snapshotItems(products, counts, now=Date.now()) {
  return Object.fromEntries(lineItems(products,counts).map(p=>[p.id,{quantity:p.quantity,name:p.name,price:currentPrice(p,now)}]));
}
export function orderTotal(items){return Object.values(items).reduce((n,p)=>n+p.quantity*p.price,0);}
export function closingMessage(nextOpenAt, now=Date.now()){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',dateStyle:'short'}), a=today.format(now);
  if(!Number.isFinite(nextOpenAt)||nextOpenAt<=now)return 'Wir haben geschlossen. Online-Bestellungen sind gerade pausiert.';
  const b=today.format(nextOpenAt);
  const next=Date.parse(a+'T12:00:00Z')+86400000;
  const day=b===a?'heute':b===today.format(next)?'morgen':new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',weekday:'long',day:'numeric',month:'long'}).format(nextOpenAt);
  return 'Wir haben geschlossen. Bestellungen zur Abholung sind '+day+' ab '+pickupTime(nextOpenAt)+' Uhr wieder möglich.';
}
const berlinParts=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',dateStyle:'short',timeStyle:'short'});
export const berlinInput=t=>berlinParts.format(t).replace(' ','T');
export function berlinTimestamp(t){
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t))return NaN;
  const t0=Date.parse(t+'Z');for(const off of [1,2]){const absolute=t0-off*3600000;if(Number.isFinite(absolute)&&berlinInput(absolute)===t)return absolute;}return NaN;
}
export function proposePickup(now=Date.now()){
  const today=Date.parse(berlinInput(now).slice(0,10)+'T12:00Z');
  for(let i=0;i<8;i++){const d=new Date(today+i*86400000), day=d.getUTCDay();if(day===0)continue;
    const iso=d.toISOString().slice(0,10)+'T'+(day===6?'10:00':'09:00');
    if(berlinTimestamp(iso)>now)return iso;}
}
