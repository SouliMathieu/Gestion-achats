import { filterOrders, orderSupplierId, summarizeOrders } from './order-filters';

export type PurchaseFilters = {from:string; to:string; supplier:string; status:string; currency:string; search:string};
export const emptyPurchaseFilters = ():PurchaseFilters => ({from:'',to:'',supplier:'',status:'',currency:'',search:''});
export const STATUS_LABELS:Record<string,string> = {
  brouillon:'Brouillon',validee:'Validée',preparation:'En préparation',envoyee:'Envoyée',recue:'Reçue'
};
export const orderDate = (order:any):string => String(order.dateCommande ?? order.date_commande ?? '').slice(0,10);
export const orderTotal = (order:any):number => Number(order.coutTotal ?? order.cout_total ?? 0);
export const orderTransport = (order:any):number => Number(order.coutTransport ?? order.cout_transport ?? 0);
export const formatMoney = (amount:number):string => amount.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});
export function filterPurchases(orders:any[], f:PurchaseFilters) {
  if (f.from && f.to && f.from > f.to) return [];
  return filterOrders(orders,f.supplier,f.status,f.search).filter(o =>
    (!f.currency || o.devise === f.currency) &&
    (!f.from || orderDate(o) >= f.from) && (!f.to || (!!orderDate(o) && orderDate(o) <= f.to)));
}
export function monthRange(months:number, now = new Date()) {
  const localDate = (date:Date) => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  const first = new Date(now.getFullYear(),now.getMonth()-months+1,1);
  return {from:localDate(first),to:localDate(now)};
}
export function monthTotals(orders:any[], currency:string, f:Pick<PurchaseFilters,'from'|'to'>, limit=12) {
  const scoped = orders.filter(o => o.devise===currency && !(o.archivee===true || o.archivee===1));
  const dates = scoped.map(orderDate).filter(d=>/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(d)).sort();
  const start = (f.from || dates[0] || '').slice(0,7);
  const end = (f.to || dates.at(-1) || '').slice(0,7);
  if (!/^\d{4}-\d{2}$/.test(start) || !/^\d{4}-\d{2}$/.test(end) || start > end) return [];
  const monthIndex = (value:string) => Number(value.slice(0,4))*12+Number(value.slice(5,7))-1;
  const last = monthIndex(end);
  const first = Math.max(monthIndex(start),last-limit+1);
  const months = Array.from({length:last-first+1},(_,i)=>{
    const m=first+i;
    return {month:String(Math.floor(m/12)).padStart(4,'0')+'-'+String(m%12+1).padStart(2,'0'),total:0,count:0};
  });
  const index = new Map(months.map(m=>[m.month,m]));
  for (const o of scoped) {
    const m=index.get(orderDate(o).slice(0,7));
    if(m){m.total += orderTotal(o);m.count++;}
  }
  return months;
}
export function supplierRanking(orders:any[], suppliers:any[], currency:string) {
  const names=new Map(suppliers.map(s=>[s.id,String(s.nom)]));
  const groups=new Map<string,{id:string;name:string;total:number;count:number}>();
  for (const order of orders) {
    if(order.archivee===true || order.archivee===1 || order.devise!==currency) continue;
    const id=orderSupplierId(order);
    const row=groups.get(id) ?? {id,name:names.get(id)??'Fournisseur inconnu',total:0,count:0};
    row.total+=orderTotal(order); row.count++;groups.set(id,row);
  }
  return [...groups.values()].sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,'fr'));
}

export function createPurchaseReport(orders:any[], suppliers:any[], filters:PurchaseFilters) {
  const filtered=filterPurchases(orders,filters);
  const names=new Map(suppliers.map(s=>[s.id,String(s.nom)]));
  const rows=filtered.map(o=>({
    number:String(o.numero??''), date:orderDate(o), supplier:names.get(orderSupplierId(o))??'Fournisseur inconnu',
    status:STATUS_LABELS[o.statut]??String(o.statut??''), currency:String(o.devise??''),
    articles:orderTotal(o)-orderTransport(o), transport:orderTransport(o), total:orderTotal(o)
  })).sort((a,b)=>b.date.localeCompare(a.date)||a.number.localeCompare(b.number,'fr'));
  if (rows.some(row=>![row.articles,row.transport,row.total].every(Number.isFinite))) throw new Error('Une commande contient un montant invalide. Corrigez-la avant l’export.');
  return {
    rows, totals:summarizeOrders(filtered), generatedAt:new Date().toISOString(),
    period: (filters.from||filters.to) ? (filters.from||'Début')+' – '+(filters.to||'Aujourd’hui / sans fin') : 'Toutes les périodes',
    supplier: filters.supplier ? names.get(filters.supplier)??'Fournisseur inconnu' : 'Tous les fournisseurs',
    status:STATUS_LABELS[filters.status]??'Tous les statuts',
    currency:filters.currency||'Toutes (séparées)',search:filters.search.trim()
  };
}
export type PurchaseReport=ReturnType<typeof createPurchaseReport>;
