import {describe, expect, it} from 'vitest';
import {filterOrders,summarizeOrders} from '../../src/services/order-filters';
import {supplierMapsDestination} from '../../src/services/supplier-maps';
describe('Filtres commandes',()=>{
  it('filtre par fournisseur, état et numéro sans mélanger les devises ni les archives',()=>{
    const orders=[{fournisseurId:'F1',numero:'CMD1',statut:'recue',devise:'MAD',coutTotal:100},
      {fournisseur_id:'F1',numero:'CMD2',statut:'envoyee',devise:'FCFA',cout_total:2000},
      {fournisseurId:'F1',numero:'CMD3',statut:'recue',devise:'MAD',coutTotal:900,archivee:1},
      {fournisseurId:'F2',numero:'CMD4',statut:'recue',devise:'MAD',coutTotal:400}];
    expect(summarizeOrders(filterOrders(orders,'F1','',''))).toEqual([{devise:'FCFA',total:2000,count:1},{devise:'MAD',total:100,count:1}]);
    expect(filterOrders(orders,'F1','recue','CMD1')).toEqual([orders[0]]);
  });
});
describe('Google Maps fournisseur',()=>{
  it.each(['https://maps.app.goo.gl/TEST','https://www.google.com/maps/place/TEST','https://maps.google.com/?q=TEST','https://goo.gl/maps/TEST'])('conserve le lien de partage %s',url=>{
    expect(supplierMapsDestination({localisation:url})).toEqual({url,exact:true});
  });
  it('ouvre les coordonnées précises, sinon une recherche explicitement approximative',()=>{
    expect(supplierMapsDestination({localisation:'35.76, -5.8'})).toEqual({url:'https://www.google.com/maps/search/?api=1&query=35.76%2C-5.8',exact:true});
    const result=supplierMapsDestination({nom:'Test',ville:'Tanger',pays:'Maroc'});
    expect(result?.exact).toBe(false);
    expect(decodeURIComponent(result!.url)).toContain('Test, Tanger, Maroc');
  });
  it.each(['https://example.com/maps','javascript:alert(1)','98, 30','https://www.google.com.evil.invalid/maps'])('refuse la localisation invalide %s',location=>{
    expect(()=>supplierMapsDestination({localisation:location})).toThrow();
  });
});
