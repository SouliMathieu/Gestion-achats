export const orderSupplierId = (order: any): string => order.fournisseurId ?? order.fournisseur_id ?? '';
export function filterOrders(orders: any[], supplier: string, status: string, search = '') {
  const query = search.trim().toLocaleLowerCase('fr');
  return orders.filter(order => !(order.archivee === true || order.archivee === 1) &&
    (!supplier || orderSupplierId(order) === supplier) &&
    (!status || order.statut === status) &&
    (!query || String(order.numero ?? '').toLocaleLowerCase('fr').includes(query)));
}
export function summarizeOrders(orders: any[]) {
  const totals = new Map<string, {devise:string; total:number; count:number}>();
  for (const order of orders) {
    if (order.archivee === true || order.archivee === 1) continue;
    const devise = String(order.devise ?? '');
    const row = totals.get(devise) ?? {devise,total:0,count:0};
    row.total += Number(order.coutTotal ?? order.cout_total ?? 0);
    row.count++;
    totals.set(devise,row);
  }
  return [...totals.values()].sort((a,b) => a.devise.localeCompare(b.devise));
}
