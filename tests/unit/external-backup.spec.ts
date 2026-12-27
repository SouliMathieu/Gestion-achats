import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { BackupService } from '../../src/services/backup.service';

const mocks = vi.hoisted(() => ({
  android: true,
  getStatus: vi.fn(),
  chooseFolder: vi.fn(),
  writeBackup: vi.fn(),
  disable: vi.fn(),
  listBackups: vi.fn(), readBackup: vi.fn(),
  exportTables: vi.fn()
}));

vi.mock('../../src/services/external-backup', () => ({
  hasExternalBackup: () => mocks.android,
  externalBackup: {
    getStatus: mocks.getStatus,
    chooseFolder: mocks.chooseFolder,
    writeBackup: mocks.writeBackup,
    disable: mocks.disable,
    listBackups: mocks.listBackups, readBackup: mocks.readBackup
  }
}));
vi.mock('../../src/services/database.service', () => ({
  default: { exportBackupTables: mocks.exportTables, onDataChanged: vi.fn() }
}));

const configured = {
  configured: true, folder: 'Afriki Achats', lastSavedAt: '',
  lastFile: '', lastDataHash: '', lastError: ''
};
const emptyTables = {articles: [], fournisseurs: [], transport: [], commandes: [], commande_lignes: [], categories: []};
const populated = {...emptyTables, fournisseurs: [{id: 'F1', nom: 'TEST'}]};

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  mocks.android = true;
  mocks.getStatus.mockReset().mockResolvedValue(configured);
  mocks.chooseFolder.mockReset();
  mocks.writeBackup.mockReset().mockImplementation(async input => ({
    ...configured, lastSavedAt: input.createdAt, lastFile: input.filename, lastDataHash: input.dataHash
  }));
  mocks.disable.mockReset();
  mocks.listBackups.mockReset();
  mocks.readBackup.mockReset();
  mocks.exportTables.mockReset().mockResolvedValue({storage: 'sqlite', tables: populated});
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('Sauvegarde externe Android', () => {
  it('écrit et confirme un véritable document via le plugin natif, sans lien blob', async () => {
    const service = new BackupService();
    const doc = await service.createBackup();
    expect(await service.exportFile(doc)).toBe('saved');
    const sent = mocks.writeBackup.mock.calls[0][0];
    expect(sent.filename).toMatch(/^afriki-achats-backup-.*\.json$/);
    expect(JSON.parse(sent.content)).toEqual(doc);
    expect(sent.dataHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('trie l’historique selon la date de création du nom, même si les fichiers ont été copiés', async () => {
    const old = {id:'old',name:'afriki-achats-backup-2026-12-26T15-00-00-000Z.json',modifiedAt:999,size:1};
    const recent = {id:'recent',name:'afriki-achats-backup-2026-12-27T15-00-00-000Z.json',modifiedAt:10,size:1};
    mocks.listBackups.mockResolvedValue({files:[old,recent]});
    const service=new BackupService();
    expect(await service.listExternalBackups()).toEqual([recent,old]);
  });

  it('relit et vérifie la sauvegarde choisie avant de l’utiliser', async () => {
    const service=new BackupService();
    const doc=await service.createBackup();
    mocks.readBackup.mockResolvedValue({content:JSON.stringify(doc)});
    const result=await service.readExternalBackup('selected');
    expect(result.report.valid).toBe(true);
    expect(mocks.readBackup).toHaveBeenCalledWith({id:'selected'});
    doc.tables.fournisseurs[0].nom='altéré';
    mocks.readBackup.mockResolvedValue({content:JSON.stringify(doc)});
    await expect(service.readExternalBackup('selected')).rejects.toThrow('SHA-256');
  });

  it('arrête l’export si le choix du dossier est annulé', async () => {
    mocks.getStatus.mockResolvedValue({...configured, configured: false});
    mocks.chooseFolder.mockResolvedValue({...configured, cancelled: true, configured: false});
    const service = new BackupService();
    expect(await service.exportFile(await service.createBackup())).toBe('cancelled');
    expect(mocks.writeBackup).not.toHaveBeenCalled();
  });

  it('ne déclare pas une sauvegarde qui n’a pas été confirmée', async () => {
    mocks.writeBackup.mockResolvedValue(configured);
    const service = new BackupService();
    await expect(service.exportFile(await service.createBackup())).rejects.toThrow('pas été confirmée');
  });

  it('ne crée pas de nouvelle sauvegarde automatique à partir d’une base vide', async () => {
    vi.useFakeTimers();
    mocks.exportTables.mockResolvedValue({storage: 'sqlite', tables: emptyTables});
    const service = new BackupService();
    service.scheduleExternalSnapshot();
    await vi.runAllTimersAsync();
    expect(mocks.exportTables).toHaveBeenCalled();
    expect(mocks.writeBackup).not.toHaveBeenCalled();
  });

  it('ne demande aucune autorisation et n’écrit rien si les copies automatiques ne sont pas activées', async () => {
    vi.useFakeTimers();
    mocks.getStatus.mockResolvedValue({...configured, configured: false});
    const service = new BackupService();
    service.scheduleExternalSnapshot();
    await vi.runAllTimersAsync();
    expect(mocks.chooseFolder).not.toHaveBeenCalled();
    expect(mocks.exportTables).not.toHaveBeenCalled();
    expect(mocks.writeBackup).not.toHaveBeenCalled();
  });
});
