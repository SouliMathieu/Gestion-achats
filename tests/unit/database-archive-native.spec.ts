// @vitest-environment node
import { expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseService } from '../../src/services/database.service';
import { NativeHarness, seed } from '../helpers/native-sqlite';

it('archive et restaure une commande SQLite sans modifier ses lignes ni son statut', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'gestion-archive-'));
  const harness = new NativeHarness(directory);
  try {
    seed(directory, 2);
    const service = new DatabaseService({ sqlite: harness.api, platform: 'android' });
    const id = 'TEST-COMMANDE';
    const original = await service.getCommandeById(id);
    expect(original).not.toBeNull();
    expect(await service.getStats()).toMatchObject({ totalCommandes: 1, totalAchats: [{ total: 12.75, devise: 'MAD' }] });

    await service.archiveCommande(id);
    const archived = await service.getCommandeById(id);
    expect(archived).toMatchObject({ archivee: 1, statut: original!.statut, lignes: original!.lignes, coutTotal: original!.coutTotal });
    expect(archived!.date_archivage).toBeTruthy();
    expect(await service.getCommandes()).toHaveLength(0);
    expect(await service.getArchivedCommandes()).toMatchObject([{ id }]);
    expect(await service.getStats()).toMatchObject({ totalCommandes: 0, totalAchats: [] });
    expect(await service.getRecentCommandes(5)).toHaveLength(0);
    expect(await service.getSupplierPurchaseTotals()).toHaveLength(0);

    await service.restoreCommande(id);
    expect(await service.getCommandeById(id)).toMatchObject({ archivee: 0, date_archivage: null, statut: original!.statut, lignes: original!.lignes });
    expect(await service.getStats()).toMatchObject({ totalCommandes: 1, totalAchats: [{ total: 12.75, devise: 'MAD' }] });
    expect(await service.getSupplierPurchaseTotals()).toMatchObject([{ total: 12.75, commandes: 1 }]);
    expect(await service.getArchivedCommandes()).toHaveLength(0);
  } finally {
    harness.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
