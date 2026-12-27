<template>
  <ion-page>
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start">
          <ion-back-button default-href="/commandes"></ion-back-button>
        </ion-buttons>
        <ion-title>Détail Commande</ion-title>
        <ion-buttons slot="end">
          <ion-button v-if="commande && !isArchived" aria-label="Modifier la commande" @click="editCommande">
            <ion-icon :icon="createOutline"></ion-icon>
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content v-if="commande">
      <!-- En-tête -->
      <div class="header-card">
        <h1>{{ commande.numero }}</h1>
        <p>{{ formatDate(commande.date_commande || commande.dateCommande) }}</p>
        <ion-badge :color="getStatusColor(commande.statut)" style="margin-top: 12px;">
          {{ getStatusLabel(commande.statut) }}
        </ion-badge>
        <ion-badge v-if="isArchived" color="medium" style="margin: 12px 0 0 8px;">
          Archivée
        </ion-badge>
      </div>

      <div class="ion-padding">
        <p v-if="isArchived">
          {{ commande.date_archivage ? 'Archivée le ' + formatDate(commande.date_archivage) + '. ' : '' }}Cette commande est conservée mais exclue des totaux des achats.
        </p>
        <ion-button v-if="!isArchived" expand="block" fill="outline" color="tertiary"
                    :disabled="archivePending" @click="confirmArchiveChange">
          <ion-icon slot="start" :icon="archiveOutline"></ion-icon>
          Archiver la commande
        </ion-button>
        <ion-button v-else expand="block" color="success"
                    :disabled="archivePending" @click="confirmArchiveChange">
          <ion-icon slot="start" :icon="arrowUndoOutline"></ion-icon>
          Restaurer la commande
        </ion-button>
      </div>

      <!-- Informations générales -->
      <ion-card>
        <ion-card-header>
          <ion-card-title>Informations</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <ion-list lines="none">
            <ion-item v-if="fournisseur" button @click="goToFournisseur">
              <ion-label>
                <h3>Fournisseur</h3>
                <p>{{ fournisseur.nom }}</p>
              </ion-label>
              <ion-icon :icon="arrowForwardOutline" slot="end"></ion-icon>
            </ion-item>

            <ion-item v-if="transportAgence" button @click="goToTransport">
              <ion-label>
                <h3>Agence de transport</h3>
                <p>{{ transportAgence.nom }}</p>
              </ion-label>
              <ion-icon :icon="arrowForwardOutline" slot="end"></ion-icon>
            </ion-item>

            <ion-item v-if="commande.mode_paiement || commande.modePaiement">
              <ion-label>
                <h3>Mode de paiement</h3>
                <p>{{ getModePaiementLabel(commande.mode_paiement || commande.modePaiement) }}</p>
              </ion-label>
            </ion-item>
          </ion-list>
        </ion-card-content>
      </ion-card>

      <!-- Articles commandés -->
      <ion-card>
        <ion-card-header>
          <ion-card-title>Articles ({{ lignes.length }})</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <ion-list v-if="lignes.length > 0">
            <ion-item v-for="ligne in lignes" :key="ligne.id">
              <ion-label>
                <h2>{{ getArticleName(ligne.article_id || ligne.articleId) }}</h2>
                <p>{{ ligne.quantite }} × {{ ligne.prix_unitaire ?? ligne.prixUnitaire }} {{ ligne.devise }}</p>
              </ion-label>
              <ion-note slot="end">
                {{ (ligne.quantite * (ligne.prix_unitaire ?? ligne.prixUnitaire)).toFixed(2) }} {{ ligne.devise }}
              </ion-note>
            </ion-item>
          </ion-list>
          <p v-else class="ion-text-center">Aucun article</p>
        </ion-card-content>
      </ion-card>

      <!-- Récapitulatif financier -->
      <ion-card>
        <ion-card-header>
          <ion-card-title>Récapitulatif</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <ion-list lines="none">
            <ion-item>
              <ion-label>Total articles</ion-label>
              <ion-note slot="end">{{ totalArticles.toFixed(2) }} {{ commande.devise }}</ion-note>
            </ion-item>

            <ion-item v-if="(commande.cout_transport || commande.coutTransport) > 0">
              <ion-label>Transport</ion-label>
              <ion-note slot="end">{{ (commande.cout_transport || commande.coutTransport).toFixed(2) }} {{ commande.devise }}</ion-note>
            </ion-item>

            <ion-item color="light">
              <ion-label>
                <h2><strong>TOTAL</strong></h2>
              </ion-label>
              <ion-note slot="end">
                <h2><strong>{{ (commande.cout_total ?? commande.coutTotal).toFixed(2) }} {{ commande.devise }}</strong></h2>
              </ion-note>
            </ion-item>
          </ion-list>
        </ion-card-content>
      </ion-card>

      <!-- Notes -->
      <ion-card v-if="commande.notes">
        <ion-card-header>
          <ion-card-title>Notes</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <p>{{ commande.notes }}</p>
        </ion-card-content>
      </ion-card>

      <!-- Changer le statut -->
      <ion-card v-if="!isArchived">
        <ion-card-header>
          <ion-card-title>Changer le statut</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <ion-list>
            <ion-item>
              <ion-select
                v-model="nouveauStatut"
                placeholder="Sélectionner un statut"
                @ionChange="updateStatut"
              >
                <ion-select-option value="brouillon">Brouillon</ion-select-option>
                <ion-select-option value="validee">Validée</ion-select-option>
                <ion-select-option value="preparation">En préparation</ion-select-option>
                <ion-select-option value="envoyee">Envoyée</ion-select-option>
                <ion-select-option value="recue">Reçue</ion-select-option>
              </ion-select>
            </ion-item>
          </ion-list>
        </ion-card-content>
      </ion-card>

      <!-- Actions -->
      <div v-if="!isArchived" class="ion-padding">
        <ion-button expand="block" color="danger" @click="confirmDelete">
          <ion-icon slot="start" :icon="trashOutline"></ion-icon>
          Supprimer la commande
        </ion-button>
      </div>
    </ion-content>

    <ion-content v-else>
      <div class="ion-padding ion-text-center">
        <ion-spinner></ion-spinner>
      </div>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonContent, IonButtons,
  IonBackButton, IonButton, IonIcon, IonCard, IonCardHeader, IonCardTitle,
  IonCardContent, IonList, IonItem, IonLabel, IonNote, IonBadge, IonSelect,
  IonSelectOption, IonSpinner, onIonViewWillEnter, alertController, toastController
} from '@ionic/vue';
import {
  createOutline, trashOutline, arrowForwardOutline, archiveOutline, arrowUndoOutline
} from 'ionicons/icons';
import DatabaseService from '@/services/database.service';

const route = useRoute();
const router = useRouter();

const commande = ref<any>(null);
const lignes = ref<any[]>([]);
const fournisseur = ref<any>(null);
const transportAgence = ref<any>(null);
const articles = ref<any[]>([]);
const nouveauStatut = ref('');
const archivePending = ref(false);
// Le stockage web utilise un booléen et SQLite un entier.
const isArchived = computed(() => commande.value?.archivee === true || commande.value?.archivee === 1);

const totalArticles = computed(() => {
  return lignes.value.reduce((sum, ligne) => {
    return sum + (ligne.quantite * (ligne.prix_unitaire ?? ligne.prixUnitaire));
  }, 0);
});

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

const getModePaiementLabel = (mode: string) => {
  const labels: any = {
    cash: 'Cash',
    virement: 'Virement',
    mobile_money: 'Mobile Money',
    cheque: 'Chèque'
  };
  return labels[mode] || mode;
};

const formatDate = (dateStr: string) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('fr-FR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};

const getArticleName = (articleId: string) => {
  const article = articles.value.find(a => a.id === articleId);
  return article ? article.nom : 'Article inconnu';
};

const loadCommande = async () => {
  const id = route.params.id as string;
  const commandeData = await DatabaseService.getCommandeById(id);
  
  commande.value = commandeData;
  if (commandeData) {
    lignes.value = commandeData.lignes || [];
    nouveauStatut.value = commandeData.statut;

    // Charger le fournisseur
    const fournisseurs = await DatabaseService.getFournisseurs();
    fournisseur.value = fournisseurs.find((f: any) => 
      f.id === (commandeData.fournisseur_id || commandeData.fournisseurId)
    );

    // Charger le transport
    transportAgence.value = null;
    if (commandeData.transport_id || commandeData.transportId) {
      const transports = await DatabaseService.getTransports();
      transportAgence.value = transports.find((t: any) => 
        t.id === (commandeData.transport_id || commandeData.transportId)
      );
    }

    // Charger les articles pour afficher les noms
    articles.value = await DatabaseService.getArticles();
  }
};

const editCommande = () => {
  sessionStorage.setItem('editingCommande', JSON.stringify(commande.value));
  router.replace('/commandes');
};

const goToFournisseur = () => {
  if (fournisseur.value) {
    router.push(`/fournisseurs/${fournisseur.value.id}`);
  }
};

const goToTransport = () => {
  if (transportAgence.value) {
    router.push(`/transport/${transportAgence.value.id}`);
  }
};

const updateStatut = async () => {
  try {
    await DatabaseService.updateCommandeStatus(commande.value.id, nouveauStatut.value);

    const toast = await toastController.create({
      message: 'Statut mis à jour',
      duration: 2000,
      color: 'success'
    });
    await toast.present();

    commande.value.statut = nouveauStatut.value;
  } catch (error) {
    console.error('Erreur mise à jour statut:', error);
  }
};

const confirmArchiveChange = async () => {
  if (!commande.value || archivePending.value) return;
  const { id, numero } = commande.value;
  const restoring = isArchived.value;

  const alert = await alertController.create({
    header: restoring ? 'Restaurer la commande' : 'Archiver la commande',
    message: restoring
      ? `Restaurer la commande "${numero}" et la réinclure dans les totaux des achats ?`
      : `Archiver la commande "${numero}" ? Elle restera consultable dans les archives mais sera exclue des totaux des achats.`,
    buttons: [
      { text: 'Annuler', role: 'cancel' },
      {
        text: restoring ? 'Restaurer' : 'Archiver',
        handler: async () => {
          if (archivePending.value) return;
          archivePending.value = true;
          try {
            if (restoring) {
              await DatabaseService.restoreCommande(id);
            } else {
              await DatabaseService.archiveCommande(id);
            }
            // Relire l'état réellement enregistré, y compris la date d'archivage.
            commande.value = await DatabaseService.getCommandeById(id);
            const toast = await toastController.create({
              message: restoring ? 'Commande restaurée dans les commandes actives.' : 'Commande archivée. Elle reste disponible dans les archives.',
              duration: 2500,
              color: 'success'
            });
            await toast.present();
          } catch (error) {
            console.error('Erreur archivage/restauration:', error);
            const toast = await toastController.create({
              message: restoring ? 'Restauration impossible.' : 'Archivage impossible.',
              duration: 3000,
              color: 'danger'
            });
            await toast.present();
          } finally {
            archivePending.value = false;
          }
        }
      }
    ]
  });
  await alert.present();
};

const confirmDelete = async () => {
  const alert = await alertController.create({
    header: 'Confirmer',
    message: `Supprimer la commande "${commande.value.numero}" ?`,
    buttons: [
      { text: 'Annuler', role: 'cancel' },
      {
        text: 'Supprimer',
        role: 'destructive',
        handler: async () => {
          await DatabaseService.deleteCommande(commande.value.id);
          const toast = await toastController.create({
            message: 'Commande supprimée',
            duration: 2000,
            color: 'success'
          });
          await toast.present();
          router.replace('/commandes');
        }
      }
    ]
  });
  await alert.present();
};

onIonViewWillEnter(loadCommande);
</script>

<style scoped>
.header-card {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  padding: 32px 16px;
  text-align: center;
}

.header-card h1 {
  margin: 0 0 8px 0;
  font-size: 24px;
}

.header-card p {
  margin: 0;
  opacity: 0.9;
}
</style>