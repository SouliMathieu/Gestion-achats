// @vitest-environment node
import {afterEach, describe, expect, it} from 'vitest';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseService} from '../../src/services/database.service';
import {NativeHarness, DatabaseSync, seed, rawSnapshot} from '../helpers/native-sqlite';
const harnesses:NativeHarness[] = [];
afterEach(() => {for (const harness of harnesses.splice(0)) harness.close();});
describe('Catalogue v3 — migration et intégrité des données',()=>{
  it('préserve exactement les cinq tables v2, y compris une commande archivée',async()=>{
    const directory=mkdtempSync(join(tmpdir(),'afriki-categories-'));
    seed(directory,2);
    const connection=new DatabaseSync(join(directory,'gestion_achats.db'));
    connection.exec("UPDATE commandes SET archivee=1,date_archivage='2026-12-27T12:00:00Z';");
    connection.close();
    const before=rawSnapshot(directory);
    const harness=new NativeHarness(directory); harnesses.push(harness);
    const service=new DatabaseService({sqlite:harness.api,platform:'android'});
    const report=await service.initDatabase();
    expect(report).toMatchObject({kind:'historical',version:3});
    expect(report.protectionId).toBeTruthy();
    const after=rawSnapshot(directory);
    for (const [table,rows] of Object.entries(before.data)) expect(after.data[table]).toEqual(rows);
    expect((await service.getCategories()).map(c=>c.nom)).toContain(before.data.articles[0].categorie);
    expect(await service.getArchivedCommandes()).toHaveLength(1);
  });
  it('crée, renomme avec les articles, bloque une suppression utilisée et restaure le catalogue',async()=>{
    const directory=mkdtempSync(join(tmpdir(),'afriki-categories-crud-'));
    seed(directory,3);
    const harness=new NativeHarness(directory); harnesses.push(harness);
    const service=new DatabaseService({sqlite:harness.api,platform:'android'});
    const created=await service.createCategory('Électronique');
    await expect(service.createCategory(' électronique ')).rejects.toThrow('existe déjà');
    await service.updateArticle('TEST-ARTICLE',{categorie:created.nom});
    await service.renameCategory(created.id,'Informatique');
    expect((await service.getArticles()).find(a=>a.id==='TEST-ARTICLE')?.categorie).toBe('Informatique');
    await expect(service.deleteCategory(created.id)).rejects.toThrow('Réaffectez');
    const backup=await service.exportBackupTables();
    await service.updateArticle('TEST-ARTICLE',{categorie:'habits'});
    await service.deleteCategory(created.id);
    expect((await service.getCategories()).some(c=>c.id===created.id)).toBe(false);
    await service.replaceBackupTables(backup.tables);
    expect(await service.getCategories()).toContainEqual({id:created.id,nom:'Informatique'});
    expect((await service.getArticles()).find(a=>a.id==='TEST-ARTICLE')?.categorie).toBe('Informatique');
  });
});
