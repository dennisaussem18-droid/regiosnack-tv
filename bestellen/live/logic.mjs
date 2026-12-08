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
