<template>
  <ion-page>
    <ion-header><ion-toolbar color="primary"><ion-buttons slot="start"><ion-back-button default-href="/dashboard"/></ion-buttons><ion-title>Rapports d’achats</ion-title></ion-toolbar></ion-header>
    <ion-content class="ion-padding">
      <ion-card>
        <ion-card-header><ion-card-title>Période et filtres</ion-card-title><ion-card-subtitle>Commandes actives uniquement · devises séparées</ion-card-subtitle></ion-card-header>
        <ion-card-content><PurchaseFilters v-model="filters" :suppliers="suppliers" :currencies="currencies" with-search/></ion-card-content>
      </ion-card>
      <p v-if="loading" role="status">Chargement des données…</p>
      <p v-else-if="error" role="alert">{{ error }} <ion-button size="small" @click="load">Réessayer</ion-button></p>
      <ion-card v-else-if="report">
        <ion-card-header><ion-card-title>{{ report.rows.length }} commande(s)</ion-card-title><ion-card-subtitle>{{ report.period }}</ion-card-subtitle></ion-card-header>
        <ion-card-content>
          <div class="totals"><div v-for="t in report.totals" :key="t.devise"><strong>{{ formatMoney(t.total) }} {{ t.devise }}</strong><span>{{ t.count }} commande(s)</span></div></div>
          <div v-if="report.rows.length" class="exports">
            <ion-button :disabled="busy" @click="download('xlsx')">Excel (.xlsx)</ion-button>
            <ion-button :disabled="busy" @click="download('pdf')">PDF</ion-button>
            <ion-button :disabled="busy" fill="outline" @click="download('csv')">CSV</ion-button>
          </div>
          <p v-if="busy" role="status">Préparation du fichier…</p>
          <p v-if="message" role="status">{{ message }}</p>
          <div v-if="report.rows.length" class="table-scroll" tabindex="0" aria-label="Liste des commandes du rapport">
            <table><thead><tr><th>Commande</th><th>Date</th><th>Fournisseur</th><th>Statut</th><th>Articles</th><th>Transport</th><th>Total</th></tr></thead>
              <tbody><tr v-for="(row,index) in report.rows.slice(0,limit)" :key="index">
                <td>{{ row.number }}</td><td>{{ row.date }}</td><td>{{ row.supplier }}</td><td>{{ row.status }}</td><td>{{ formatMoney(row.articles) }} {{ row.currency }}</td><td>{{ formatMoney(row.transport) }} {{ row.currency }}</td><td>{{ formatMoney(row.total) }} {{ row.currency }}</td>
              </tr></tbody>
            </table>
          </div>
          <p v-else>Aucune commande pour ces filtres.</p>
          <ion-button v-if="report.rows.length>limit" fill="clear" expand="block" @click="limit+=50">Afficher 50 lignes de plus</ion-button>
          <p v-if="report.rows.length">Les exports contiennent toutes les lignes filtrées, même celles non affichées.</p>
        </ion-card-content>
      </ion-card>
      <p v-else role="alert">Une commande contient un montant invalide. Vérifiez les données et les filtres.</p>
    </ion-content>
  </ion-page>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { IonPage,IonHeader,IonToolbar,IonButtons,IonBackButton,IonTitle,IonContent,IonCard,IonCardHeader,IonCardTitle,IonCardSubtitle,IonCardContent,IonButton,onIonViewWillEnter } from '@ionic/vue';
import PurchaseFilters from '@/components/PurchaseFilters.vue';
import DatabaseService from '@/services/database.service';
import { createPurchaseReport,emptyPurchaseFilters,formatMoney } from '@/services/purchase-analytics';
import { reportCsv,reportPdf,reportXlsx } from '@/services/report-export';
import { saveDocument } from '@/services/document-export';
const route=useRoute();
const orders=ref<any[]>([]),suppliers=ref<any[]>([]);
const filters=ref(emptyPurchaseFilters());
const currencies=computed(()=>[...new Set(orders.value.map(o=>String(o.devise??'')).filter(Boolean))].sort());
const report=computed(()=>{try{return createPurchaseReport(orders.value,suppliers.value,filters.value);}catch{return null;}});
const limit=ref(50),busy=ref(false),loading=ref(true),error=ref(''),message=ref('');
watch(filters,()=>{limit.value=50;message.value='';});
async function load(){
  loading.value=true;error.value='';
  try{[orders.value,suppliers.value]=await Promise.all([DatabaseService.getCommandes(),DatabaseService.getFournisseurs()]);}
  catch{error.value='Impossible de charger les commandes.';}
  finally{loading.value=false;}
}
onIonViewWillEnter(async()=>{
  const selected=emptyPurchaseFilters();
  for(const key of Object.keys(selected) as Array<keyof typeof selected>){const value=route.query[key];if(typeof value==='string')selected[key]=value;}
  filters.value=selected;await load();
});
async function download(ext:'xlsx'|'pdf'|'csv'){
  if(!report.value||busy.value||!report.value.rows.length)return;
  busy.value=true;message.value='';
  const snapshot=report.value;
  try{
    const data=ext==='xlsx'?reportXlsx(snapshot):ext==='csv'?reportCsv(snapshot):await reportPdf(snapshot);
    const mime={xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',csv:'text/csv',pdf:'application/pdf'}[ext];
    const result=await saveDocument('afriki-rapport-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+ext,mime,data);
    message.value=result==='saved'?'Fichier enregistré et vérifié.':result==='cancelled'?'Export annulé.':'Téléchargement lancé.';
  }catch(e){message.value=e instanceof Error?e.message:'Export impossible.';}
  finally{busy.value=false;}
}
</script>
<style scoped>
ion-card{margin:0 0 16px}.totals{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin-bottom:12px}.totals div{display:grid;gap:5px;background:var(--ion-color-light);padding:12px;border-radius:10px}.totals strong{color:var(--ion-color-primary);font-size:20px;overflow-wrap:anywhere}.exports{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:12px}.table-scroll{overflow-x:auto;margin:16px 0}table{border-collapse:collapse;width:100%;font-size:13px}td,th{text-align:left;padding:10px;border-bottom:1px solid var(--ion-color-light-shade);white-space:nowrap}th{background:var(--ion-color-light);font-weight:600}td:nth-child(n+5){text-align:right}td:nth-child(3){white-space:normal;min-width:140px}
</style>
