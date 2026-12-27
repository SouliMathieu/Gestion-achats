<template>
  <ion-page>
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start">
          <ion-back-button default-href="/commandes" />
        </ion-buttons>
        <ion-title>Commandes archivées</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-list v-if="commandes.length">
        <ion-item-sliding v-for="commande in commandes" :key="commande.id">
          <ion-item button @click="router.push('/commandes/' + commande.id)">
            <ion-label>
              <h2>{{ commande.numero }}</h2>
              <p>{{ formatDate(commande.dateCommande || commande.date_commande) }} · Archivée le {{ formatDate(commande.date_archivage) }}</p>
              <h3>{{ Number(commande.coutTotal ?? commande.cout_total ?? 0).toFixed(2) }} {{ commande.devise }}</h3>
            </ion-label>
            <ion-badge color="medium">{{ commande.statut }}</ion-badge>
          </ion-item>
          <ion-item-options side="end">
            <ion-item-option color="success" @click="confirmRestore(commande, $event)">
              <ion-icon slot="start" :icon="arrowUndoOutline" />
              Restaurer
            </ion-item-option>
          </ion-item-options>
        </ion-item-sliding>
      </ion-list>
      <div v-else class="empty-state">Aucune commande archivée.</div>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton,
  IonContent, IonList, IonItemSliding, IonItem, IonItemOptions, IonItemOption,
  IonIcon, IonLabel, IonBadge, onIonViewWillEnter, alertController, toastController
} from '@ionic/vue';
import { arrowUndoOutline } from 'ionicons/icons';
import DatabaseService from '@/services/database.service';

const router = useRouter();
const commandes = ref<any[]>([]);
const formatDate = (value?: string) => value ? new Date(value).toLocaleDateString('fr-FR') : '—';
const load = async () => {
  commandes.value = await DatabaseService.getArchivedCommandes();
};

const restore = async (id: string) => {
  try {
    await DatabaseService.restoreCommande(id);
    await load();
    const toast = await toastController.create({
      message: 'Commande restaurée dans les commandes actives.',
      duration: 2500, color: 'success'
    });
    await toast.present();
  } catch (error) {
    const toast = await toastController.create({
      message: error instanceof Error ? error.message : 'Restauration impossible.',
      duration: 3000, color: 'danger'
    });
    await toast.present();
  }
};

const confirmRestore = async (commande: any, event: Event) => {
  const sliding = (event.target as HTMLElement).closest('ion-item-sliding') as any;
  sliding?.close();
  const alert = await alertController.create({
    header: 'Restaurer la commande',
    message: `Restaurer la commande "${commande.numero}" et la réinclure dans les totaux des achats ?`,
    buttons: [
      { text: 'Annuler', role: 'cancel' },
      { text: 'Restaurer', handler: () => restore(commande.id) }
    ]
  });
  await alert.present();
};

onIonViewWillEnter(load);
</script>

<style scoped>
.empty-state {
  padding: 3rem 1rem;
  text-align: center;
  color: var(--ion-color-medium);
}
</style>
