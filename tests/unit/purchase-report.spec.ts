// @vitest-environment node
import { describe,it,expect } from 'vitest';
import { emptyPurchaseFilters, filterPurchases, monthTotals, monthRange, supplierRanking, createPurchaseReport } from '../../src/services/purchase-analytics';
import { reportCsv, reportXlsx, pdfFromJpegs } from '../../src/services/report-export';
const suppliers=[{id:'F1',nom:'Fournisseur É & <A>'},{id:'F2',nom:'=FORMULE()'}];
const orders=[
  {numero:'C1',dateCommande:'2026-01-05',fournisseurId:'F1',coutTotal:120.5,coutTransport:20,devise:'MAD',statut:'recue'},
  {numero:'C2',date_commande:'2026-03-02',fournisseur_id:'F2',cout_total:5000,cout_transport:500,devise:'FCFA',statut:'validee'},
  {numero:'C3',dateCommande:'2026-03-03',fournisseurId:'F1',coutTotal:900,devise:'MAD',statut:'recue',archivee:1},
  {numero:'C4',dateCommande:'2026-03-04',fournisseurId:'F1',coutTotal:50,devise:'MAD',statut:'brouillon'},
];
const all=emptyPurchaseFilters();
describe('Rapports actifs et multidevises',()=>{
  it('cumule sans les archives et sans mélanger les devises',()=>{
    const report=createPurchaseReport(orders,suppliers,all);
    expect(report.rows).toHaveLength(3);
    expect(report.totals).toEqual([{devise:'FCFA',total:5000,count:1},{devise:'MAD',total:170.5,count:2}]);
    expect(report.rows.find(r=>r.number==='C1')).toMatchObject({articles:100.5,transport:20,total:120.5});
  });
  it('combine les dates, fournisseur, devise, statut et recherche',()=>{
    expect(filterPurchases(orders,{...all,from:'2026-03-01',to:'2026-03-04',supplier:'F1',currency:'MAD',status:'brouillon',search:'c4'}).map(o=>o.numero)).toEqual(['C4']);
    expect(filterPurchases(orders,{...all,from:'2026-04-01',to:'2026-03-01'})).toEqual([]);
    expect(monthRange(6,new Date(2026,2,5))).toEqual({from:'2025-10-01',to:'2026-03-05'});
  });
  it('affiche les mois sans achats et classe par devise',()=>{
    const months=monthTotals(orders,'MAD',{from:'2026-01-01',to:'2026-03-31'});
    expect(months).toEqual([{month:'2026-01',total:120.5,count:1},{month:'2026-02',total:0,count:0},{month:'2026-03',total:50,count:1}]);
    expect(supplierRanking(orders,suppliers,'MAD')).toEqual([{id:'F1',name:suppliers[0].nom,total:170.5,count:2}]);
  });
  it('exporte CSV protégé contre les formules et XLSX avec des nombres réels',()=>{
    const report=createPurchaseReport(orders,suppliers,all);
    const csv=new TextDecoder().decode(reportCsv(report));
    expect(csv).toContain("'=FORMULE()");expect(csv).toContain('170,50');expect(csv).not.toContain('C3');
    const xlsx=reportXlsx(report);
    const data=new TextDecoder().decode(xlsx);
    expect([...xlsx.slice(0,4)]).toEqual([80,75,3,4]);
    expect(data).toContain('Fournisseur É &amp; &lt;A&gt;');
    expect(data).toContain('<v>120.5</v>');
    expect(data).toContain('name="Synthèse"');
    expect(data).not.toContain('<f>');
  });
  it('construit un PDF paginé avec les offsets exacts des objets',()=>{
    const pdf=pdfFromJpegs([{bytes:new Uint8Array([255,216,255,217]),width:1,height:1}]);
    const content=Buffer.from(pdf),text=content.toString('latin1');
    const start=Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(content.subarray(start,start+4).toString()).toBe('xref');
    const offsets=text.slice(start).split('\n').slice(3,8);
    offsets.forEach((line,index)=>expect(content.subarray(Number(line.slice(0,10)),Number(line.slice(0,10))+7).toString()).toBe((index+1)+' 0 obj'));
    expect(text).toContain('/Count 1');
  });
});
