import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import CommandeDetailPage from '../../src/views/CommandeDetailPage.vue';
import CommandesPage from '../../src/views/CommandesPage.vue';
import ArchivedCommandesPage from '../../src/views/ArchivedCommandesPage.vue';
import DashboardPage from '../../src/views/DashboardPage.vue';
import DatabaseService from '../../src/services/database.service';
import { TABLE_NAMES } from '../../src/services/database-schema';

const mocks = vi.hoisted(() => ({
  alert: vi.fn(),
  toast: vi.fn(),
  enter: [] as Array<() => unknown>,
  route: { params: { id: 'C1' }, query: {} as Record<string,string> },
  router: { push: vi.fn(), replace: vi.fn() }
}));

vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => mocks.router
}));

vi.mock('@ionic/vue', async () => {
  const { defineComponent, h, onMounted } = await import('vue');
  const names = [
    'IonPage', 'IonHeader', 'IonToolbar', 'IonTitle', 'IonContent', 'IonButtons',
    'IonBackButton', 'IonButton', 'IonIcon', 'IonCard', 'IonCardHeader', 'IonCardTitle',
    'IonCardSubtitle', 'IonCardContent', 'IonList', 'IonItem', 'IonLabel', 'IonNote', 'IonBadge',
    'IonSelect', 'IonSelectOption', 'IonSearchbar', 'IonSpinner', 'IonSegment', 'IonSegmentButton',
    'IonListHeader', 'IonItemSliding', 'IonItemOptions', 'IonItemOption', 'IonFab',
    'IonFabButton', 'IonModal', 'IonInput', 'IonTextarea', 'IonRefresher', 'IonRefresherContent'
  ];
  return {
    ...Object.fromEntries(names.map(name => [
      name,
      defineComponent({
        name,
        setup: (_, { slots }) => () => h(name === 'IonButton' || name === 'IonItemOption' ? 'button' : 'div', slots.default?.())
      })
    ])),
    onIonViewWillEnter: (callback: () => unknown) => {
      mocks.enter.push(callback);
      onMounted(callback);
    },
    alertController: { create: mocks.alert },
    toastController: { create: mocks.toast }
  };
});

const wrappers: VueWrapper[] = [];
const open = (component: any) => {
  const wrapper = mount(component);
  wrappers.push(wrapper);
  return wrapper;
};
const button = (wrapper: VueWrapper, label: string) => {
  const match = wrapper.findAll('button').find(el => el.text() === label);
  if (!match) throw new Error('Bouton introuvable : ' + label);
  return match;
};
const confirm = async (label: string) => {
  const options = mocks.alert.mock.calls.at(-1)?.[0];
  const action = options.buttons.find((item: any) => item.text === label);
  await action.handler();
  await flushPromises();
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  mocks.enter.length = 0;
  mocks.route.query = {};
  mocks.alert.mockReset().mockResolvedValue({ present: vi.fn() });
  mocks.toast.mockReset().mockResolvedValue({ present: vi.fn() });
  for (const table of TABLE_NAMES) localStorage.setItem(table, '[]');
  localStorage.setItem('fournisseurs', JSON.stringify([{ id: 'F1', nom: 'Fournisseur test' }]));
  localStorage.setItem('articles', JSON.stringify([{ id: 'A1', nom: 'Article test' }]));
  localStorage.setItem('commandes', JSON.stringify([
    { id: 'C1', numero: 'CMD-ancienne', dateCommande: '2025-05-01', fournisseurId: 'F1', coutTotal: 120, coutTransport: 20, devise: 'MAD', statut: 'recue', notes: 'Note conservée' },
    { id: 'C2', numero: 'CMD-active', dateCommande: '2025-06-01', fournisseurId: 'F1', coutTotal: 250, coutTransport: 0, devise: 'MAD', statut: 'validee' }
  ]));
  localStorage.setItem('commande_lignes', JSON.stringify([
    { id: 'L1', commande_id: 'C1', articleId: 'A1', quantite: 2, prixUnitaire: 50, devise: 'MAD' }
  ]));
});
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('Archivage dans la fiche commande', () => {
  it('confirme, archive, actualise les vues en cache et restaure sans perdre les données', async () => {
    const detail = open(CommandeDetailPage);
    const active = open(CommandesPage);
    const archived = open(ArchivedCommandesPage);
    const dashboard = open(DashboardPage);
    await flushPromises();
    expect(active.text()).toContain('CMD-ancienne');
    expect(archived.text()).not.toContain('CMD-ancienne');
    expect(dashboard.text()).toContain('370 MAD');
    const previousLines = localStorage.getItem('commande_lignes');

    await button(detail, 'Archiver la commande').trigger('click');
    await flushPromises();
    expect(mocks.alert.mock.calls.at(-1)?.[0].buttons[0].role).toBe('cancel');
    // Le simple affichage de la confirmation ne modifie pas la commande.
    expect(await DatabaseService.getArchivedCommandes()).toHaveLength(0);
    await confirm('Archiver');
    expect(detail.text()).toContain('Archivée');
    expect(detail.text()).toContain('Note conservée');
    expect(detail.text()).toContain('120.00 MAD');
    expect(detail.text()).not.toContain('Supprimer la commande');
    expect(detail.text()).not.toContain('Changer le statut');

    // Simuler le retour sur les trois pages Ionic conservées en mémoire.
    for (const enter of mocks.enter.slice(1)) await enter();
    await flushPromises();
    expect(active.text()).not.toContain('CMD-ancienne');
    expect(archived.text()).toContain('CMD-ancienne');
    expect(dashboard.text()).toContain('250 MAD');
    expect(dashboard.text()).not.toContain('370 MAD');
    expect(dashboard.text()).not.toContain('CMD-ancienne');
    expect(await DatabaseService.getSupplierPurchaseTotals()).toMatchObject([{ total: 250, commandes: 1 }]);
    expect(localStorage.getItem('commande_lignes')).toBe(previousLines);
    expect(await DatabaseService.getCommandeById('C1')).toMatchObject({ archivee: true, statut: 'recue', notes: 'Note conservée' });

    await button(detail, 'Restaurer la commande').trigger('click');
    await flushPromises();
    await confirm('Restaurer');
    expect(button(detail, 'Archiver la commande').exists()).toBe(true);
    expect(detail.text()).toContain('Changer le statut');
    for (const enter of mocks.enter.slice(1)) await enter();
    await flushPromises();
    expect(active.text()).toContain('CMD-ancienne');
    expect(archived.text()).not.toContain('CMD-ancienne');
    expect(dashboard.text()).toContain('370 MAD');
    expect(await DatabaseService.getCommandeById('C1')).toMatchObject({ archivee: false, date_archivage: null, statut: 'recue' });
    expect(localStorage.getItem('commande_lignes')).toBe(previousLines);
  });

  it('ouvre la liste filtrée depuis un fournisseur et exclut les autres commandes', async () => {
    localStorage.setItem('fournisseurs', JSON.stringify([{id:'F1',nom:'Fournisseur A'},{id:'F2',nom:'Fournisseur B'}]));
    const orders = JSON.parse(localStorage.getItem('commandes')!);
    orders[1].fournisseurId = 'F2';
    localStorage.setItem('commandes',JSON.stringify(orders));
    mocks.route.query = {fournisseur:'F1'};
    const active = open(CommandesPage);
    await flushPromises();
    expect(active.text()).toContain('CMD-ancienne');
    expect(active.text()).not.toContain('CMD-active');
    expect(active.text()).toContain('120.00 MAD');
  });

  it('reconnaît le format entier de SQLite et affiche la restauration', async () => {
    const orders = JSON.parse(localStorage.getItem('commandes')!);
    orders[0].archivee = 1;
    orders[0].date_archivage = '2026-01-02';
    localStorage.setItem('commandes', JSON.stringify(orders));
    const wrapper = open(CommandeDetailPage);
    await flushPromises();
    expect(button(wrapper, 'Restaurer la commande').exists()).toBe(true);
    expect(wrapper.text()).toContain('exclue des totaux');
  });

  it('garde la commande active si la sauvegarde de l’archivage échoue', async () => {
    vi.spyOn(DatabaseService, 'archiveCommande').mockRejectedValue(new Error('TEST'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const wrapper = open(CommandeDetailPage);
    await flushPromises();
    await button(wrapper, 'Archiver la commande').trigger('click');
    await flushPromises();
    await confirm('Archiver');
    expect(button(wrapper, 'Archiver la commande').exists()).toBe(true);
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ message: 'Archivage impossible.', color: 'danger' }));
    expect(await DatabaseService.getArchivedCommandes()).toHaveLength(0);
  });
});
