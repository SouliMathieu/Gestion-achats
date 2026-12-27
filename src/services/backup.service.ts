import { Capacitor } from '@capacitor/core';
import DatabaseService from './database.service';
import { onNativeDataChanged } from './database-events';
import { externalBackup, hasExternalBackup, type ExternalBackupStatus, type ExternalBackupFile } from './external-backup';
import { initialCategories } from './categories';
import { TABLE_NAMES, LEGACY_TABLE_NAMES, CURRENT_SCHEMA, type TableName } from './database-schema';

export const BACKUP_FORMAT = 'afriki-achats-backup';
export const BACKUP_FORMAT_VERSION = 3;
const SNAPSHOT_DB = 'afriki-achats-backup-store';
const SNAPSHOT_STORE = 'snapshots';
const MAX_SNAPSHOTS = 10;
const MAX_BACKUP_BYTES = 50 * 1024 * 1024;

export interface BackupDocument {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  app: string;
  createdAt: string;
  sourceStorage: 'sqlite' | 'localStorage';
  schemaVersion: number;
  tables: Record<TableName, any[]>;
  sha256: string;
}

export interface BackupValidation {
  valid: boolean;
  createdAt: string;
  counts: Record<TableName, number>;
  sourceStorage: string;
}

function stable(value: any): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + stable(value[k])).join(',') + '}';
}

async function sha256(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Le contrôle cryptographique SHA-256 n’est pas disponible sur cet appareil.');
  const bytes = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

function payloadOf(doc: BackupDocument): string {
  const payload = Object.fromEntries(Object.entries(doc).filter(([key]) => key !== 'sha256'));
  return stable(payload);
}

function columnsFor(table: TableName): Set<string> {
  return new Set(CURRENT_SCHEMA[table].split('\n').flatMap(line => {
    const match = line.trim().match(/^([a-zA-Z_][a-zA-Z0-9_]*) (?:TEXT|REAL|INTEGER)\b/);
    return match ? [match[1]] : [];
  }));
}

const aliases: Partial<Record<TableName, Record<string, string>>> = {
  articles: {fournisseurId:'fournisseur_id', dateCreation:'date_creation', dateModification:'date_modification'},
  fournisseurs: {reseauxSociaux:'reseaux_sociaux', articlesPrincipaux:'articles_principaux', dateCreation:'date_creation', dateModification:'date_modification'},
  transport: {villeDepart:'ville_depart', paysDepart:'pays_depart', villeArrivee:'ville_arrivee', paysArrivee:'pays_arrivee', dureeTrajet:'duree_trajet', modeTarification:'mode_tarification', grilleTarifaire:'grille_tarifaire', dateCreation:'date_creation', dateModification:'date_modification'},
  commandes: {dateCommande:'date_commande', fournisseurId:'fournisseur_id', transportId:'transport_id', coutTransport:'cout_transport', coutTotal:'cout_total', modePaiement:'mode_paiement', dateCreation:'date_creation', dateModification:'date_modification'},
  commande_lignes: {commandeId:'commande_id', articleId:'article_id', prixUnitaire:'prix_unitaire'}
};

function adaptRowsForSqlite(tables: Record<TableName, any[]>): Record<TableName, any[]> {
  const adapted = {} as Record<TableName, any[]>;
  for (const table of TABLE_NAMES) {
    const allowed = columnsFor(table);
    adapted[table] = tables[table].map((row: any, index: number) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Ligne invalide dans ' + table + ' (' + (index + 1) + ').');
      const output: Record<string, any> = {};
      for (const [key, value] of Object.entries(row)) {
        const column = aliases[table]?.[key] ?? key;
        if (!allowed.has(column)) throw new Error('Champ non compatible avec SQLite : ' + table + '.' + key + '. Aucune donnée ne sera ignorée.');
        if (value !== null && typeof value === 'object') throw new Error('Valeur imbriquée incompatible avec SQLite : ' + table + '.' + key + '.');
        if (Object.prototype.hasOwnProperty.call(output, column)) {
          if (stable(output[column]) !== stable(value)) throw new Error('Deux champs contradictoires correspondent à la même colonne dans ' + table + '.');
          continue;
        }
        output[column] = column === 'archivee' && typeof value === 'boolean' ? Number(value) : value;
      }
      return output;
    });
  }
  return adapted;
}

function validateRows(tables: Record<TableName, any[]>, version = BACKUP_FORMAT_VERSION): Record<TableName, any[]> {
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) throw new Error('Le bloc de données de la sauvegarde est invalide.');
  const keys = Object.keys(tables).sort();
  const expected: TableName[] = version < 3 ? LEGACY_TABLE_NAMES : TABLE_NAMES;
  if (stable(keys) !== stable([...expected].sort())) throw new Error('La sauvegarde ne contient pas exactement les collections attendues pour sa version.');
  for (const table of expected) {
    if (!Array.isArray(tables[table])) throw new Error('Collection invalide : ' + table + '.');
    const seenIds = new Set<string>();
    for (const [index, row] of tables[table].entries()) {
      if (typeof row?.id !== 'string' || !row.id.trim()) throw new Error('Identifiant absent ou invalide dans ' + table + ' (' + (index + 1) + ').');
      if (seenIds.has(row.id)) throw new Error('Identifiant dupliqué dans ' + table + ' : ' + row.id + '.');
      seenIds.add(row.id);
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Enregistrement invalide dans ' + table + ' (' + (index + 1) + ').');
      for (const [key, value] of Object.entries(row)) {
        if (value === undefined || typeof value === 'function' || typeof value === 'bigint') throw new Error('Valeur non prise en charge dans ' + table + '.' + key + '.');
        const validateJsonValue = (item: any, path: string): void => {
          if (item === null || typeof item === 'string' || typeof item === 'boolean') return;
          if (typeof item === 'number' && Number.isFinite(item)) return;
          if (Array.isArray(item)) {
            item.forEach((child, i) => validateJsonValue(child, path + '[' + i + ']'));
            return;
          }
          if (typeof item === 'object' && Object.getPrototypeOf(item) === Object.prototype) {
            for (const [childKey, child] of Object.entries(item)) validateJsonValue(child, path + '.' + childKey);
            return;
          }
          throw new Error('Valeur JSON non prise en charge dans ' + path + '.');
        };
        validateJsonValue(value, table + '.' + key);
      }
    }
  }
  if (version >= 3) {
    const names = new Set<string>();
    for (const row of tables.categories) {
      if (typeof row.nom !== 'string' || !row.nom.trim() || names.has(row.nom)) throw new Error('Catalogue de catégories invalide.');
      names.add(row.nom);
    }
  }
  const ids = (table: TableName) => new Set(tables[table].map(row => row.id));
  const suppliers = ids('fournisseurs'), transports = ids('transport'), articles = ids('articles'), orders = ids('commandes');
  const has = (row: any, a: string, b: string) => Object.prototype.hasOwnProperty.call(row, a) ? row[a] : row[b] ?? null;
  for (const row of tables.articles) {
    const supplier = has(row,'fournisseur_id','fournisseurId');
    if (supplier && !suppliers.has(supplier)) throw new Error('Un article référence un fournisseur absent.');
  }
  for (const row of tables.commandes) {
    const supplier = has(row,'fournisseur_id','fournisseurId');
    const transport = has(row,'transport_id','transportId');
    if (!supplier || !suppliers.has(supplier)) throw new Error('Une commande référence un fournisseur absent.');
    if (transport && !transports.has(transport)) throw new Error('Une commande référence un transport absent.');
  }
  for (const row of tables.commande_lignes) {
    const order = has(row,'commande_id','commandeId'), article = has(row,'article_id','articleId');
    if (!order || !orders.has(order)) throw new Error('Une ligne référence une commande absente.');
    if (!article || !articles.has(article)) throw new Error('Une ligne référence un article absent.');
  }
  return tables;
}

function openSnapshotDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Le stockage local des sauvegardes n’est pas disponible sur cette plateforme.'));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(SNAPSHOT_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) db.createObjectStore(SNAPSHOT_STORE, {keyPath: 'id'});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Ouverture du coffre de sauvegardes impossible.'));
  });
}

async function snapshotPut(doc: BackupDocument): Promise<void> {
  const db = await openSnapshotDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
      tx.objectStore(SNAPSHOT_STORE).put({id: doc.createdAt, doc});
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('Sauvegarde locale annulée.'));
    });
    const all = await snapshotList(db);
    const stale = all.slice(MAX_SNAPSHOTS);
    if (stale.length) await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
      for (const item of stale) tx.objectStore(SNAPSHOT_STORE).delete(item.id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}

async function snapshotList(db?: IDBDatabase): Promise<Array<{id:string;doc:BackupDocument}>> {
  const own = !db;
  const handle = db ?? await openSnapshotDb();
  try {
    return await new Promise((resolve, reject) => {
      const request = handle.transaction(SNAPSHOT_STORE, 'readonly').objectStore(SNAPSHOT_STORE).getAll();
      request.onsuccess = () => resolve((request.result || []).sort((a,b) => b.id.localeCompare(a.id)));
      request.onerror = () => reject(request.error);
    });
  } finally { if (own) handle.close(); }
}

// Names embed UTC creation time; file modification dates can change on copying.
export function externalBackupTime(file: ExternalBackupFile): number {
  const match = file.name.match(/^afriki-achats-backup-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z/);
  const date = match ? Date.parse(match[1] + 'T' + match[2] + ':' + match[3] + ':' + match[4] + '.' + match[5] + 'Z') : NaN;
  return Number.isFinite(date) ? date : file.modifiedAt;
}

export class BackupService {
  private externalDelay: ReturnType<typeof setTimeout> | undefined;
  private externalQueue: Promise<unknown> = Promise.resolve();
  private externalError = '';

  async getExternalStatus(): Promise<ExternalBackupStatus> {
    const status = await externalBackup.getStatus();
    return {...status, lastError: this.externalError || status.lastError};
  }

  async listExternalBackups(): Promise<ExternalBackupFile[]> {
    if (!hasExternalBackup() || !(await externalBackup.getStatus()).configured) return [];
    const {files} = await externalBackup.listBackups();
    return [...files].sort((a,b) => externalBackupTime(b) - externalBackupTime(a) || b.name.localeCompare(a.name));
  }

  async readExternalBackup(id: string): Promise<{doc: BackupDocument; report: BackupValidation}> {
    const {content} = await externalBackup.readBackup({id});
    if (new Blob([content]).size > MAX_BACKUP_BYTES) throw new Error('Le fichier dépasse 50 Mo.');
    return this.validateBackup(JSON.parse(content));
  }

  async selectExternalFolder(): Promise<boolean> {
    const result = await externalBackup.chooseFolder();
    if (result.cancelled) return false;
    if (!result.configured) throw new Error('Le dossier choisi n’est pas accessible.');
    this.externalError = '';
    return true;
  }

  async disableExternalBackup(): Promise<void> {
    if (this.externalDelay) clearTimeout(this.externalDelay);
    await externalBackup.disable();
    this.externalError = '';
  }

  private async writeExternal(doc: BackupDocument, automatic: boolean): Promise<'saved' | 'skipped'> {
    const status = await externalBackup.getStatus();
    if (!status.configured) {
      if (automatic) return 'skipped';
      throw new Error('Choisissez d’abord un dossier de sauvegarde.');
    }
    // Ne crée pas automatiquement une copie vide qui pourrait être prise pour
    // la dernière sauvegarde utile. Les anciens fichiers ne sont jamais effacés.
    if (automatic && LEGACY_TABLE_NAMES.every(table => doc.tables[table].length === 0) && (doc.tables.categories.length === 0 || stable([...doc.tables.categories].sort((a,b)=>a.id.localeCompare(b.id))) === stable(initialCategories([]).sort((a,b)=>a.id.localeCompare(b.id))))) return 'skipped';
    const dataHash = await sha256(stable(doc.tables));
    if (automatic && status.lastSavedAt.slice(0, 10) === doc.createdAt.slice(0, 10) &&
        status.lastDataHash === dataHash) return 'skipped';
    const result = await externalBackup.writeBackup({
      filename: this.backupFilename(doc),
      content: JSON.stringify(doc, null, 2),
      dataHash,
      createdAt: doc.createdAt,
      records: TABLE_NAMES.reduce((sum, table) => sum + doc.tables[table].length, 0)
    });
    if (!result.lastFile || result.lastSavedAt !== doc.createdAt || result.lastDataHash !== dataHash) {
      throw new Error('La création du fichier externe n’a pas été confirmée.');
    }
    this.externalError = '';
    return 'saved';
  }

  private backupFilename(doc: BackupDocument): string {
    return 'afriki-achats-backup-' + doc.createdAt.replace(/[:.]/g,'-') + '.json';
  }

  private async runExternal<T>(work: () => Promise<T>): Promise<T> {
    const next = this.externalQueue.then(work);
    this.externalQueue = next.catch(() => undefined);
    return next;
  }

  // Déclenché au démarrage et après chaque mutation réussie de SQLite.
  // Le délai regroupe les écritures rapprochées ; aucun échec d’export ne
  // doit annuler une opération métier déjà validée.
  scheduleExternalSnapshot(delay = 1000): void {
    if (!hasExternalBackup()) return;
    if (this.externalDelay) clearTimeout(this.externalDelay);
    this.externalDelay = setTimeout(() => {
      this.externalDelay = undefined;
      void this.runExternal(async () => {
        if (!(await externalBackup.getStatus()).configured) return;
        await this.writeExternal(await this.createBackup(), true);
      }).catch(error => {
        this.externalError = error instanceof Error ? error.message : 'Sauvegarde externe impossible.';
        console.warn('Sauvegarde automatique externe non confirmée.');
      });
    }, delay);
  }

  async createBackup(): Promise<BackupDocument> {
    const exported = await DatabaseService.exportBackupTables();
    const tables = validateRows(exported.tables);
    const payload = {
      format: BACKUP_FORMAT as typeof BACKUP_FORMAT,
      formatVersion: BACKUP_FORMAT_VERSION,
      app: 'Afriki Achats',
      createdAt: new Date().toISOString(),
      sourceStorage: exported.storage,
      schemaVersion: BACKUP_FORMAT_VERSION,
      tables
    };
    const doc: BackupDocument = {...payload, sha256: await sha256(stable(payload))};
    if (new Blob([JSON.stringify(doc)]).size > MAX_BACKUP_BYTES) throw new Error('La sauvegarde dépasse la taille maximale autorisée de 50 Mo.');
    return doc;
  }

  async validateBackup(input:unknown):Promise<{doc:BackupDocument;report:BackupValidation}>{
    if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Fichier de sauvegarde invalide.');
    const doc=input as BackupDocument;
    if(doc.format!==BACKUP_FORMAT||![1,2,3].includes(doc.formatVersion)||doc.schemaVersion!==doc.formatVersion)throw new Error('Format ou version de sauvegarde non compatible.');
    if(typeof doc.createdAt!=='string'||!Number.isFinite(Date.parse(doc.createdAt)))throw new Error('Date de sauvegarde invalide.');
    if(!['sqlite','localStorage'].includes(doc.sourceStorage))throw new Error('Origine de sauvegarde inconnue.');
    if(typeof doc.sha256!=='string'||!/^[a-f0-9]{64}$/.test(doc.sha256))throw new Error('Empreinte de sauvegarde invalide.');
    let tables=validateRows(doc.tables,doc.formatVersion);
    if(await sha256(payloadOf(doc))!==doc.sha256)throw new Error('L’empreinte SHA-256 ne correspond pas. Le fichier est altéré ou incomplet.');
    let validated:BackupDocument={...doc,tables};
    if(doc.formatVersion===1) tables={...tables,commandes:tables.commandes.map((o:any)=>({...o,archivee:false,date_archivage:null}))};
    if(doc.formatVersion<3){
      tables={...tables,categories:initialCategories(tables.articles)};
      validated={...doc,formatVersion:3,schemaVersion:3,tables,sha256:''};
      validated.sha256=await sha256(payloadOf(validated));
    }
    return{doc:validated,report:{valid:true,createdAt:doc.createdAt,counts:Object.fromEntries(TABLE_NAMES.map(t=>[t,tables[t].length])) as Record<TableName,number>,sourceStorage:doc.sourceStorage}};
  }

  async saveAutomaticSnapshot(): Promise<BackupDocument> {
    const doc = await this.createBackup();
    await snapshotPut(doc);
    return doc;
  }

  async ensureDailySnapshot(): Promise<void> {
    this.scheduleExternalSnapshot();
    const today = new Date().toISOString().slice(0,10);
    const existing = await snapshotList();
    if (existing.some(item => item.id.slice(0,10) === today)) return;
    await this.saveAutomaticSnapshot();
  }

  async listAutomaticSnapshots(): Promise<Array<BackupValidation & {id:string}>> {
    const items = await snapshotList();
    return Promise.all(items.map(async item => ({id:item.id,...(await this.validateBackup(item.doc)).report})));
  }

  async restoreAutomaticSnapshot(id: string): Promise<BackupValidation> {
    const items = await snapshotList();
    const item = items.find(snapshot => snapshot.id === id);
    if (!item) throw new Error('Cette copie automatique n’est plus disponible.');
    return this.restoreBackup(item.doc);
  }

  async restoreBackup(input: unknown): Promise<BackupValidation> {
    const {doc, report} = await this.validateBackup(input);
    const safety = await this.createBackup();
    await snapshotPut(safety);
    if (hasExternalBackup() && (await externalBackup.getStatus()).configured) {
      // Do not replace existing data unless the independent safety copy was confirmed.
      await this.runExternal(() => this.writeExternal(safety, false));
    }
    const isWeb = Capacitor.getPlatform() === 'web';
    const target = isWeb ? doc.tables : adaptRowsForSqlite(doc.tables);
    await DatabaseService.replaceBackupTables(target);
    const after = await this.createBackup();
    const expected = isWeb ? doc.tables : target;
    for (const table of TABLE_NAMES) {
      const sortRows = (rows: any[]) => [...rows].sort((a,b)=>stable(a).localeCompare(stable(b)));
      if (stable(sortRows(after.tables[table])) !== stable(sortRows(expected[table]))) {
        throw new Error('La vérification après restauration a échoué pour ' + table + '. Une copie de sécurité préalable est conservée.');
      }
    }
    return report;
  }

  async importFile(file: File): Promise<{doc: BackupDocument; report: BackupValidation}> {
    if (file.size > MAX_BACKUP_BYTES) throw new Error('Le fichier dépasse la taille maximale de 50 Mo.');
    let parsed: unknown;
    try { parsed = JSON.parse(await file.text()); }
    catch { throw new Error('Le fichier n’est pas un JSON valide.'); }
    return this.validateBackup(parsed);
  }

  async exportFile(doc: BackupDocument): Promise<'shared' | 'downloaded' | 'saved' | 'cancelled'> {
    if (hasExternalBackup()) {
      if (!(await externalBackup.getStatus()).configured && !await this.selectExternalFolder()) return 'cancelled';
      await this.runExternal(() => this.writeExternal(doc, false));
      return 'saved';
    }
    const content = JSON.stringify(doc, null, 2);
    const blob = new Blob([content], {type:'application/json'});
    const filename = this.backupFilename(doc);
    const file = new File([blob], filename, {type:'application/json'});
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' && navigator.canShare({files:[file]})) {
      try {
        await navigator.share({files:[file],title:'Sauvegarde Afriki Achats',text:'Copie de sauvegarde de vos données.'});
        return 'shared';
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
        throw error;
      }
    }
    const url = URL.createObjectURL(blob);
    try {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      return 'downloaded';
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  }
}

export const backupService = new BackupService();
onNativeDataChanged(() => backupService.scheduleExternalSnapshot());
