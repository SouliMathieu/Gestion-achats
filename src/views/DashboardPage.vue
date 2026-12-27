<template>
  <ion-page>
    <ion-header>
      <ion-toolbar color="primary">
        <ion-title>Tableau de bord</ion-title>
        <ion-buttons slot="end">
          <ion-button @click="refresh">
            <ion-icon :icon="refreshOutline"></ion-icon>
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" @ionRefresh="handleRefresh">
        <ion-refresher-content></ion-refresher-content>
      </ion-refresher>

      <!-- Statistiques -->
      <div class="stats-grid">
        <ion-card class="stat-card" button @click="goTo('/articles')">
          <ion-card-content>
            <div class="stat-icon">📦</div>
            <h2>{{ stats.totalArticles }}</h2>
            <p>Articles</p>
          </ion-card-content>
        </ion-card>

        <ion-card class="stat-card" button @click="goTo('/fournisseurs')">
          <ion-card-content>
            <div class="stat-icon">🏪</div>
            <h2>{{ stats.totalFournisseurs }}</h2>
            <p>Fournisseurs</p>
          </ion-card-content>
        </ion-card>

        <ion-card class="stat-card" button @click="goTo('/commandes')">
          <ion-card-content>
            <div class="stat-icon">📋</div>
            <h2>{{ stats.totalCommandes }}</h2>
            <p>Commandes</p>
          </ion-card-content>
        </ion-card>

        <ion-card class="stat-card">
          <ion-card-content>
            <div class="stat-icon">💰</div>
            <div v-if="stats.totalAchats.length > 0">
              <h2 v-for="total in stats.totalAchats" :key="total.devise">
                {{ Number(total.total).toFixed(Number.isInteger(Number(total.total)) ? 0 : 2) }} {{ total.devise }}
              </h2>
            </div>
            <h2 v-else>0</h2>
            <p>Total achats</p>
          </ion-card-content>
        </ion-card>
      </div>

      <!-- Actions rapides -->
      <ion-card>
        <ion-card-header>
          <ion-card-title>Actions rapides</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <div class="quick-actions">
            <ion-button expand="block" @click="quickCreate('/articles')">
              <ion-icon slot="start" :icon="addOutline"></ion-icon>
              Nouvel article
            </ion-button>
            <ion-button expand="block" @click="quickCreate('/commandes')">
              <ion-icon slot="start" :icon="cartOutline"></ion-icon>
              Nouvelle commande
            </ion-button>
            <ion-button expand="block" fill="outline" @click="goTo('/rapports')">Rapports d’achats</ion-button>
            <ion-button expand="block" fill="outline" @click="goTo('/commandes/archivees')">Commandes archivées</ion-button>
            <ion-button expand="block" fill="outline" @click="goTo('/sauvegardes')">
              <ion-icon slot="start" :icon="cloudDownloadOutline"></ion-icon>
              Sauvegarde et restauration
            </ion-button>
          </div>
        </ion-card-content>
      </ion-card>
      <ion-card>
        <ion-card-header><ion-card-title>Analyse des achats</ion-card-title><ion-card-subtitle>Période, fournisseur et devises · archives exclues</ion-card-subtitle></ion-card-header>
        <ion-card-content><PurchaseAnalytics :orders="allOrders" :suppliers="suppliers" @reports="openReports"/></ion-card-content>
      </ion-card>
      <ion-card>
        <ion-card-header><ion-card-title>Sauvegarde</ion-card-title></ion-card-header>
        <ion-card-content>
          <p v-if="backupInfo">{{ backupInfo }}</p>
          <p v-else>Vérifiez régulièrement votre dernière copie externe.</p>
          <ion-button size="small" fill="outline" @click="goTo('/sauvegardes')">Gérer les sauvegardes</ion-button>
        </ion-card-content>
      </ion-card>

      <!-- Commandes récentes -->
      <ion-card>
        <ion-card-header>
          <ion-card-title>Commandes récentes</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <ion-list v-if="recentCommandes.length > 0">
            <ion-item 
              v-for="commande in recentCommandes" 
              :key="commande.id"
              button
              @click="goToCommande(commande.id)"
            >
              <ion-label>
                <h2>{{ commande.numero }}</h2>
                <p>{{ formatDate(commande.date_commande || commande.dateCommande) }}</p>
                <h3>{{ commande.cout_total ?? commande.coutTotal }} {{ commande.devise }}</h3>
              </ion-label>
              <ion-badge slot="end" :color="getStatusColor(commande.statut)">
                {{ getStatusLabel(commande.statut) }}
              </ion-badge>
            </ion-item>
          </ion-list>
          <p v-else class="ion-text-center ion-padding">Aucune commande</p>
        </ion-card-content>
      </ion-card>

      <ion-card>
        <ion-card-header><ion-card-title>Achats par fournisseur</ion-card-title><ion-card-subtitle>Commandes actives, transport inclus, devises séparées</ion-card-subtitle></ion-card-header>
        <ion-card-content>
          <ion-searchbar v-model="supplierSearch" placeholder="Rechercher un fournisseur…" :debounce="250"/>
          <ion-item lines="none">
            <ion-select label="Fournisseur" v-model="selectedSupplier">
              <ion-select-option value="">Tous</ion-select-option>
              <ion-select-option v-for="item in supplierOptions" :key="item.id" :value="item.id">{{ item.nom }}</ion-select-option>
            </ion-select>
          </ion-item>
          <div v-if="selectedSupplier">
            <p><strong>{{ visibleSupplierTotals.reduce((sum, item) => sum + Number(item.commandes), 0) }} commande(s) active(s)</strong></p>
            <ion-button fill="outline" size="small" @click="goToSupplierOrders(selectedSupplier)">Voir ses commandes</ion-button>
          </div>
          <ion-list v-if="visibleSupplierTotals.length">
            <ion-item v-for="item in visibleSupplierTotals" :key="item.fournisseurId + '-' + item.devise" button @click="goToSupplierOrders(item.fournisseurId)">
              <ion-label><h2>{{ item.fournisseurNom }}</h2><p>{{ item.commandes }} commande(s)</p></ion-label>
              <ion-note slot="end">{{ Number(item.total).toFixed(2) }} {{ item.devise }}</ion-note>
            </ion-item>
          </ion-list>
          <p v-else class="ion-text-center">Aucun achat pour cette sélection.</p>
        </ion-card-content>
      </ion-card>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useRouter } from 'vue-router';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonContent, IonButtons,
  IonButton, IonIcon, IonCard, IonCardHeader, IonCardTitle, IonCardSubtitle, IonCardContent,
  IonList, IonItem, IonLabel, IonBadge, IonNote, IonSelect, IonSelectOption, IonSearchbar, IonRefresher, IonRefresherContent, onIonViewWillEnter
} from '@ionic/vue';
import {
  refreshOutline, addOutline, cartOutline, cloudDownloadOutline
} from 'ionicons/icons';
import PurchaseAnalytics from '@/components/PurchaseAnalytics.vue';
import type { PurchaseFilters } from '@/services/purchase-analytics';
import { backupService } from '@/services/backup.service';
import { hasExternalBackup } from '@/services/external-backup';
import DatabaseService from '@/services/database.service';

const router = useRouter();

const stats = ref({
  totalArticles: 0,
  totalFournisseurs: 0,
  totalCommandes: 0,
  totalAchats: [] as any[]
});

const allOrders = ref<any[]>([]);
const backupInfo = ref('');
const openReports=(filters:PurchaseFilters)=>router.push({path:'/rapports',query:{...filters}});
const quickCreate=(path:string)=>router.push({path,query:{new:'1'}});
const recentCommandes = ref<any[]>([]);
const supplierTotals = ref<any[]>([]);
const suppliers = ref<any[]>([]);
const selectedSupplier = ref('');
const supplierSearch = ref('');
const supplierOptions = computed(() => suppliers.value.filter(row => row.id === selectedSupplier.value ||
  row.nom.toLocaleLowerCase('fr').includes(supplierSearch.value.trim().toLocaleLowerCase('fr'))).sort((a,b) => a.nom.localeCompare(b.nom,'fr')));
const visibleSupplierTotals = computed(() => supplierTotals.value.filter(row =>
  (!selectedSupplier.value || row.fournisseurId === selectedSupplier.value) &&
  (selectedSupplier.value || row.fournisseurNom.toLocaleLowerCase('fr').includes(supplierSearch.value.trim().toLocaleLowerCase('fr')))));
const goToSupplierOrders = (id: string) => router.push({path:'/commandes',query:{fournisseur:id}});


const loadStats = async () => {
  const statsData = await DatabaseService.getStats();
  if (statsData) {
    stats.value = statsData;
  }
};

const loadRecentCommandes = async () => {
  recentCommandes.value = await DatabaseService.getRecentCommandes(5);
};

const formatDate = (dateStr: string) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('fr-FR');
};

const getStatusColor = (statut: string) => {
  const colors: any = {
    brouillon: 'medium',
    validee: 'primary',
    preparation: 'warning',
    envoyee: 'secondary',
    recue: 'success'
  };
  return colors[statut] || 'medium';
};

const getStatusLabel = (statut: string) => {
  const labels: any = {
    brouillon: 'Brouillon',
    validee: 'Validée',
    preparation: 'En préparation',
    envoyee: 'Envoyée',
    recue: 'Reçue'
  };
  return labels[statut] || statut;
};

const refresh = async () => {
  await loadStats(); await loadRecentCommandes(); supplierTotals.value = await DatabaseService.getSupplierPurchaseTotals(); suppliers.value = await DatabaseService.getFournisseurs(); allOrders.value = await DatabaseService.getCommandes();
  if (hasExternalBackup()) {
    try { const status=await backupService.getExternalStatus(); backupInfo.value=status.lastError || (status.lastSavedAt ? 'Dernière copie externe vérifiée : '+new Date(status.lastSavedAt).toLocaleString('fr-FR') : 'Aucune copie externe vérifiée.'); } catch { backupInfo.value='Vérification de la sauvegarde indisponible.'; }
  }
  if (selectedSupplier.value && !suppliers.value.some(row => row.id === selectedSupplier.value)) selectedSupplier.value = '';
};

const handleRefresh = async (event: any) => {
  try { await refresh(); } finally { event.target.complete(); }
};

const goTo = (path: string) => {
  router.push(path);
};

const goToCommande = (id: string) => {
  router.push(`/commandes/${id}`);
};

onIonViewWillEnter(refresh);
</script>

<style scoped>
.stats-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  padding: 16px;
}

.stat-card {
  margin: 0;
  cursor: pointer;
  transition: transform 0.2s;
}

.stat-card:active {
  transform: scale(0.98);
}

.stat-card ion-card-content {
  text-align: center;
  padding: 20px;
}

.stat-icon {
  font-size: 48px;
  margin-bottom: 8px;
}

.stat-card h2 {
  font-size: 32px;
  font-weight: bold;
  color: var(--ion-color-primary);
  margin: 8px 0;
}

.stat-card p {
  font-size: 14px;
  color: var(--ion-color-medium);
  margin: 0;
}

.quick-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>