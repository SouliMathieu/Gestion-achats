<template>
  <ion-page>
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start">
          <ion-back-button default-href="/dashboard"></ion-back-button>
        </ion-buttons>
        <ion-title>Sauvegardes et restauration</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      <ion-card>
        <ion-card-header>
          <ion-card-title>Créer une sauvegarde</ion-card-title>
          <ion-card-subtitle>Exporter les six collections de l’application dans un fichier JSON vérifié.</ion-card-subtitle>
        </ion-card-header>
        <ion-card-content>
          <p>La sauvegarde contient les articles, fournisseurs, transports, commandes lignes de commande et catégories.</p>
          <template v-if="isAndroid">
            <p>Sur Android, choisissez un dossier partagé (par exemple Documents/Afriki Achats). Les fichiers JSON y restent même après la désinstallation.</p>
            <p v-if="externalStatus?.configured"><strong>Dossier :</strong> {{ externalStatus.folder }}</p>
            <p v-if="externalStatus?.lastSavedAt"><strong>Dernière copie externe vérifiée :</strong> {{ formatDate(externalStatus.lastSavedAt) }}<br>{{ externalStatus.lastFile }} · {{ externalStatus.lastRecords ?? 0 }} enregistrements</p>
            <p v-else>Aucune copie externe vérifiée.</p>
            <ion-button fill="clear" size="small" :disabled="busy" @click="verifyLatest">Vérifier la dernière copie</ion-button>
            <p v-if="externalStatus?.lastError" role="alert" style="color: var(--ion-color-danger)">{{ externalStatus.lastError }}</p>
            <ion-button expand="block" fill="outline" :disabled="busy" @click="configureExternal">
              {{ externalStatus?.configured ? 'Changer le dossier de sauvegarde' : 'Choisir un dossier et activer les copies automatiques' }}
            </ion-button>
            <ion-button v-if="externalStatus?.configured" expand="block" fill="clear" size="small" :disabled="busy" @click="disableExternal">
              Désactiver les copies externes automatiques
            </ion-button>
          </template>
          <ion-button expand="block" :disabled="busy" @click="createAndExport">
            <ion-icon slot="start" :icon="downloadOutline"></ion-icon>
            {{ isAndroid ? 'Créer une copie externe vérifiée' : 'Créer et télécharger' }}
          </ion-button>
        </ion-card-content>
      </ion-card>

      <ion-card v-if="isAndroid && externalStatus?.configured">
        <ion-card-header>
          <ion-card-title>Historique des sauvegardes externes</ion-card-title>
          <ion-card-subtitle>{{ externalFiles.length }} fichier(s) dans le dossier · du plus récent au plus ancien</ion-card-subtitle>
        </ion-card-header>
        <ion-card-content>
          <ion-button fill="clear" size="small" :disabled="busy" @click="refreshExternal">Actualiser</ion-button>
          <p v-if="historyError" role="alert">{{ historyError }}</p>
          <ion-list v-else-if="externalFiles.length">
            <ion-item v-for="(file, index) in externalFiles.slice(0, historyLimit)" :key="file.id">
              <ion-label class="ion-text-wrap">
                <h2>{{ formatDate(new Date(externalBackupTime(file)).toISOString()) }}</h2>
                <p v-if="index === 0"><strong>La plus récente</strong></p>
                <p>{{ (file.size / 1024).toFixed(1) }} Ko · {{ file.name }}</p>
              </ion-label>
              <ion-button slot="end" fill="outline" :disabled="busy" @click="previewExternal(file.id)">Vérifier / restaurer</ion-button>
            </ion-item>
          </ion-list>
          <p v-else>Aucun fichier de sauvegarde trouvé dans ce dossier.</p>
          <ion-button v-if="externalFiles.length > historyLimit" expand="block" fill="clear" @click="historyLimit += 15">Voir plus</ion-button>
          <p>Les fichiers ne sont vérifiés qu’à l’ouverture. Les anciennes copies sont conservées.</p>
        </ion-card-content>
      </ion-card>

      <ion-card>
        <ion-card-header>
          <ion-card-title>Sauvegarde chiffrée · Google Drive</ion-card-title>
          <ion-card-subtitle>Conservez une copie hors de cet appareil, sans synchroniser vos données.</ion-card-subtitle>
        </ion-card-header>
        <ion-card-content>
          <p>Le fichier est chiffré avant de quitter l'application. Choisissez un mot de passe unique d’au moins 12 caractères. Conservez-le en lieu sûr : sans lui, la restauration est impossible.</p>
          <div class="password-fields">
            <label>Mot de passe<input v-model="exportPassword" type="password" autocomplete="new-password" :disabled="busy"></label>
            <label>Confirmation<input v-model="exportConfirmation" type="password" autocomplete="new-password" :disabled="busy"></label>
          </div>
          <ion-button expand="block" :disabled="busy || exportPassword.length < 12 || exportPassword !== exportConfirmation" @click="exportProtected(false)">Enregistrer la copie protégée</ion-button>
          <ion-button v-if="isAndroid" expand="block" fill="outline" :disabled="busy || exportPassword.length < 12 || exportPassword !== exportConfirmation" @click="exportProtected(true)">Envoyer vers Google Drive</ion-button>
          <p>{{ isAndroid ? 'Sélectionnez Google Drive dans les options de partage, puis confirmez l’envoi dans Drive.' : 'Déposez ensuite le fichier téléchargé dans Google Drive.' }} Vérifiez sa présence dans Drive. L'envoi n'est pas automatique ; les copies locales existantes restent non chiffrées.</p>
          <p>Utilisez deux dossiers Drive distincts (Téléphone et Ordinateur).</p>
        </ion-card-content>
      </ion-card>

      <ion-card ref="restoreCard">
        <ion-card-header>
          <ion-card-title>Restaurer une sauvegarde</ion-card-title>
          <ion-card-subtitle>Choisir un fichier JSON précédemment exporté.</ion-card-subtitle>
        </ion-card-header>
        <ion-card-content>
          <p>Le fichier sera vérifié avant toute modification. Une copie de sécurité des données actuelles sera créée avant la restauration.</p>
          <input ref="fileInput" class="file-input" type="file" accept=".json,application/json" @change="onFileSelected">
          <ion-button expand="block" fill="outline" :disabled="busy" @click="chooseFile">
            <ion-icon slot="start" :icon="cloudUploadOutline"></ion-icon>
            Choisir un fichier de sauvegarde
          </ion-button>
          <div v-if="protectedPending" class="password-fields">
            <label>Mot de passe de la sauvegarde<input v-model="restorePassword" type="password" autocomplete="off" :disabled="busy" @keyup.enter="unlockProtected"></label>
            <ion-button expand="block" :disabled="busy || !restorePassword" @click="unlockProtected">Déchiffrer et vérifier</ion-button>
            <ion-button fill="clear" :disabled="busy" @click="protectedPending = null; restorePassword = ''">Annuler</ion-button>
          </div>
          <div v-if="pending" class="ion-margin-top">
            <ion-item lines="none">
              <ion-icon slot="start" :icon="shieldCheckmarkOutline" color="success"></ion-icon>
              <ion-label>
                <h2>Fichier vérifié</h2>
                <p>{{ formatDate(pending.report.createdAt) }}</p>
                <p>Origine : {{ pending.report.sourceStorage }}</p>
              </ion-label>
            </ion-item>
            <ion-list>
              <ion-item v-for="table in tableLabels" :key="table.key">
                <ion-label>{{ table.label }}</ion-label>
                <ion-note slot="end">{{ pending.report.counts[table.key] }}</ion-note>
              </ion-item>
            </ion-list>
            <ion-button expand="block" color="danger" :disabled="busy" @click="confirmRestore">
              Restaurer cette sauvegarde
            </ion-button>
          </div>
        </ion-card-content>
      </ion-card>

      <ion-card>
        <ion-card-header>
          <ion-card-title>Copies automatiques locales</ion-card-title>
          <ion-card-subtitle>Jusqu’à 10 instantanés quotidiens conservés sur cet appareil.</ion-card-subtitle>
        </ion-card-header>
        <ion-card-content>
          <ion-button fill="clear" size="small" :disabled="busy" @click="loadSnapshots">
            <ion-icon slot="start" :icon="refreshOutline"></ion-icon>
            Actualiser
          </ion-button>
          <ion-list v-if="snapshots.length">
            <ion-item v-for="snapshot in snapshots" :key="snapshot.createdAt">
              <ion-icon slot="start" :icon="timeOutline"></ion-icon>
              <ion-label>
                <h2>{{ formatDate(snapshot.createdAt) }}</h2>
                <p>{{ totalRows(snapshot.counts) }} enregistrements · {{ snapshot.sourceStorage }}</p>
              </ion-label>
              <ion-button slot="end" size="small" fill="outline" :disabled="busy" @click="confirmSnapshotRestore(snapshot.id)">
                Restaurer
              </ion-button>
            </ion-item>
          </ion-list>
          <p v-else class="ion-text-center ion-padding">Aucune copie automatique disponible.</p>
        </ion-card-content>
      </ion-card>

      <ion-card color="light">
        <ion-card-content>
          <ion-icon :icon="informationCircleOutline" color="primary"></ion-icon>
          <strong>Important</strong>
          <p>Les copies automatiques locales restent sur cet appareil. Pour protéger les données en cas de perte, de panne ou de réinitialisation du téléphone, téléchargez régulièrement une sauvegarde et conservez-la ailleurs (ordinateur, clé USB ou espace cloud).</p>
          <p>Une restauration remplace les données actuelles. Vérifiez le fichier et les quantités avant de confirmer.</p>
        </ion-card-content>
      </ion-card>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { ref, nextTick } from 'vue';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonContent,
  IonCard, IonCardHeader, IonCardTitle, IonCardSubtitle, IonCardContent, IonButton, onIonViewWillEnter,
  IonIcon, IonItem, IonLabel, IonList, IonNote, alertController, toastController
} from '@ionic/vue';
import {
  downloadOutline, cloudUploadOutline, shieldCheckmarkOutline, timeOutline,
  refreshOutline, informationCircleOutline
} from 'ionicons/icons';
import { backupService, externalBackupTime, type BackupDocument, type BackupValidation } from '@/services/backup.service';
import { encryptBackup, decryptBackup, isProtectedBackup, MAX_PROTECTED_BYTES } from '@/services/protected-backup';
import { saveDocument } from '@/services/document-export';
import { hasExternalBackup, type ExternalBackupStatus, type ExternalBackupFile } from '@/services/external-backup';

const busy = ref(false);
const exportPassword = ref('');
const exportConfirmation = ref('');
const restorePassword = ref('');
const protectedPending = ref<unknown>(null);
const isAndroid = hasExternalBackup();
const externalStatus = ref<ExternalBackupStatus | null>(null);
const externalFiles = ref<ExternalBackupFile[]>([]);
const historyError = ref('');
const historyLimit = ref(15);
const restoreCard = ref<any>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const pending = ref<{doc: BackupDocument; report: BackupValidation} | null>(null);
const snapshots = ref<Array<BackupValidation & {id:string}>>([]);
const tableLabels = [
  {key:'articles',label:'Articles'},
  {key:'fournisseurs',label:'Fournisseurs'},
  {key:'transport',label:'Transports'},
  {key:'commandes',label:'Commandes'},
  {key:'commande_lignes',label:'Lignes de commande'},
  {key:'categories',label:'Catégories'}
] as const;

const formatDate = (value: string) => new Date(value).toLocaleString('fr-FR');
const totalRows = (counts: Record<string,number>) => Object.values(counts).reduce((sum,n)=>sum+n,0);
const notify = async (message: string, color: 'success'|'warning'|'danger' = 'success') => {
  const toast = await toastController.create({message,duration:3500,color});
  await toast.present();
};

const refreshExternal = async () => {
  if (!isAndroid) return;
  try {
    externalStatus.value = await backupService.getExternalStatus();
    externalFiles.value = await backupService.listExternalBackups();
    historyError.value = '';
  } catch { historyError.value = 'Impossible de lire les sauvegardes externes. Actualisez ou choisissez à nouveau le dossier.'; }
};

const previewExternal = async (id: string) => {
  busy.value = true;
  pending.value = null; protectedPending.value = null; restorePassword.value = '';
  try {
    pending.value = await backupService.readExternalBackup(id);
    await nextTick();
    restoreCard.value?.$el?.scrollIntoView({behavior:'smooth',block:'start'});
    await notify('Fichier vérifié. Contrôlez les quantités avant de restaurer.');
  } catch (error) {
    await notify(error instanceof Error ? error.message : 'Fichier inaccessible ou invalide.', 'danger');
  } finally { busy.value = false; }
};

const verifyLatest = async () => {
  await refreshExternal();
  if (historyError.value) { await notify(historyError.value, 'warning'); return; }
  const file = externalFiles.value[0];
  if (!file) { await notify('Aucune copie externe trouvée.', 'warning'); return; }
  await previewExternal(file.id);
};

const configureExternal = async () => {
  busy.value = true;
  try {
    if (!await backupService.selectExternalFolder()) return;
    const doc = await backupService.createBackup();
    const result = await backupService.exportFile(doc);
    if (result === 'saved') await notify('Dossier configuré ; fichier enregistré et relu.');
  } catch (error) {
    await notify(error instanceof Error ? error.message : 'Configuration impossible.', 'danger');
  } finally {
    await refreshExternal();
    busy.value = false;
  }
};

const disableExternal = async () => {
  busy.value = true;
  try {
    await backupService.disableExternalBackup();
    await notify('Copies automatiques externes désactivées. Les fichiers existants sont conservés.');
  } catch { await notify('Désactivation impossible.', 'danger'); }
  finally {
    await refreshExternal();
    busy.value = false;
  }
};

const createAndExport = async () => {
  busy.value = true;
  try {
    const doc = await backupService.createBackup();
    const result = await backupService.exportFile(doc);
    if (result === 'saved') await notify('Sauvegarde enregistrée dans le dossier choisi, puis relue et vérifiée.');
    else if (result === 'shared') await notify('Sauvegarde vérifiée et partagée.');
    else if (result === 'downloaded') await notify('Sauvegarde vérifiée. Le téléchargement a été lancé.');
    else await notify('Export annulé. Aucune donnée n’a été modifiée.', 'warning');
  } catch (error) {
    await notify(error instanceof Error ? error.message : 'Impossible de créer la sauvegarde.', 'danger');
  } finally { await refreshExternal(); busy.value = false; }
};

const exportProtected = async (share: boolean) => {
  if (busy.value || exportPassword.value.length < 12 || exportPassword.value !== exportConfirmation.value) return;
  busy.value = true;
  const password = exportPassword.value;
  exportPassword.value = ''; exportConfirmation.value = '';
  try {
    const doc = await backupService.createBackup();
    const content = await encryptBackup(doc, password);
    // Verify the encrypted envelope by decrypting and validating it before export.
    await backupService.validateBackup(await decryptBackup(JSON.parse(content), password));
    const name = 'afriki-protege-' + (isAndroid ? 'telephone-' : 'ordinateur-') + new Date().toISOString().replace(/[:.]/g,'-') + '.json';
    const result = await saveDocument(name, 'application/json', new TextEncoder().encode(content), share);
    if (result === 'shared') await notify('Partage ouvert. Confirmez l’envoi dans Drive et vérifiez le fichier.', 'warning');
    else if (result === 'saved') await notify('Copie protégée enregistrée et relue.');
    else if (result === 'downloaded') await notify('Téléchargement lancé. Déposez le fichier dans Drive.');
    else await notify('Export annulé.', 'warning');
  } catch (error) { await notify(error instanceof Error ? error.message : 'Export protégé impossible.', 'danger'); }
  finally { busy.value = false; }
};
const unlockProtected = async () => {
  if (busy.value || !protectedPending.value || !restorePassword.value) return;
  busy.value = true;
  const password = restorePassword.value;
  restorePassword.value = '';
  try {
    pending.value = await backupService.validateBackup(await decryptBackup(protectedPending.value, password));
    protectedPending.value = null;
    await notify('Fichier déchiffré et vérifié. Contrôlez les quantités.');
  } catch (error) { await notify(error instanceof Error ? error.message : 'Déchiffrement impossible.', 'danger'); }
  finally { busy.value = false; }
};
const chooseFile = () => fileInput.value?.click();

const onFileSelected = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  busy.value = true;
  pending.value = null;
  try {
    protectedPending.value = null; restorePassword.value = '';
    if (file.size > MAX_PROTECTED_BYTES) throw new Error('Fichier trop volumineux.');
    const parsed = JSON.parse(await file.text());
    if (isProtectedBackup(parsed)) {
      protectedPending.value = parsed;
      return;
    }
    if (file.size > 50 * 1024 * 1024) throw new Error('Le fichier dépasse 50 Mo.');
    pending.value = await backupService.validateBackup(parsed);
    await notify('Fichier valide. Vérifiez les quantités avant de restaurer.', 'success');
  } catch (error) {
    await notify(error instanceof Error ? error.message : 'Fichier de sauvegarde invalide.', 'danger');
  } finally { busy.value = false; }
};

const confirmRestore = async () => {
  if (!pending.value) return;
  const alert = await alertController.create({
    header: 'Confirmer la restauration',
    message: (Object.entries(pending.value.report.counts).filter(([key]) => key !== 'categories').every(([, count]) => count === 0) ? 'Attention : cette sauvegarde ne contient aucune donnée métier. ' : '') + 'Toutes les données actuelles seront remplacées. Une copie de sécurité sera créée avant l’opération. Voulez-vous continuer ?',
    buttons: [
      {text:'Annuler',role:'cancel'},
      {text:'Restaurer',role:'destructive',handler:()=>{ void performRestore(); }}
    ]
  });
  await alert.present();
};

const performRestore = async () => {
  if (!pending.value) return;
  busy.value = true;
  try {
    await backupService.restoreBackup(pending.value.doc);
    pending.value = null;
    await loadSnapshots();
    await notify('Restauration terminée et vérifiée.', 'success');
    window.location.reload();
  } catch (error) {
    await notify(error instanceof Error ? error.message : 'La restauration a échoué.', 'danger');
  } finally { busy.value = false; }
};

const confirmSnapshotRestore = async (id: string) => {
  const snapshot = snapshots.value.find(item => item.id === id);
  const empty = snapshot && Object.entries(snapshot.counts).filter(([key]) => key !== 'categories').every(([, count]) => count === 0);
  const alert = await alertController.create({
    header: 'Restaurer cette copie ?',
    message: empty ? 'Attention : cette copie contient 0 enregistrement. La restaurer videra les données actuelles. Une copie de sécurité sera créée avant la restauration.' : 'Les données actuelles seront remplacées. Une copie de sécurité sera créée avant la restauration.',
    buttons: [
      {text:'Annuler',role:'cancel'},
      {text:'Restaurer',role:'destructive',handler:()=>{ void performSnapshotRestore(id); }}
    ]
  });
  await alert.present();
};

const performSnapshotRestore = async (id: string) => {
  busy.value = true;
  try {
    await backupService.restoreAutomaticSnapshot(id);
    pending.value = null;
    await loadSnapshots();
    await notify('Copie automatique restaurée et vérifiée.', 'success');
    window.location.reload();
  } catch (error) {
    await notify(error instanceof Error ? error.message : 'La restauration de la copie a échoué.', 'danger');
  } finally { busy.value = false; }
};

const loadSnapshots = async () => {
  try { snapshots.value = await backupService.listAutomaticSnapshots(); }
  catch (error) { await notify(error instanceof Error ? error.message : 'Lecture des copies automatiques impossible.', 'warning'); }
};

onIonViewWillEnter(async () => { await loadSnapshots(); await refreshExternal(); });
</script>

<style scoped>
.file-input { display: none; }
.password-fields{display:grid;gap:10px;margin:12px 0}.password-fields label{display:grid;gap:6px;font-weight:600}.password-fields input{width:100%;min-height:44px;border:1px solid var(--ion-color-medium);border-radius:8px;background:var(--ion-background-color,#fff);color:var(--ion-text-color,#111);padding:10px}
</style>
