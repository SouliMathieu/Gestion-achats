import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseService } from '../../src/services/database.service';
afterEach(()=>localStorage.clear());
describe('Catégories Web/Electron',()=>{
  it('conserve les articles existants et persiste même les catégories inutilisées',async()=>{
    localStorage.setItem('articles',JSON.stringify([{id:'A',categorie:'Ancienne',notes:'à garder'}]));
    const service=new DatabaseService({platform:'web'});
    const old=(await service.getCategories()).find(c=>c.nom==='Ancienne')!;
    await service.renameCategory(old.id,'Nouvelle');
    expect(await service.getArticles()).toMatchObject([{id:'A',categorie:'Nouvelle',notes:'à garder'}]);
    const unused=await service.createCategory('Parfums');
    const restarted=new DatabaseService({platform:'web'});
    expect(await restarted.getCategories()).toContainEqual(unused);
    await expect(restarted.deleteCategory(old.id)).rejects.toThrow('Réaffectez');
    await restarted.deleteCategory(unused.id);
    expect(await restarted.getCategories()).not.toContainEqual(unused);
  });
});
