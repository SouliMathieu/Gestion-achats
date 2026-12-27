<template>
  <section class="analytics">
    <PurchaseFilters v-model="filters" :suppliers="suppliers" :currencies="currencies"/>
    <div class="analytics-kpis">
      <div><span>Commandes actives</span><strong>{{ filtered.length }}</strong></div>
      <div v-for="total in totals" :key="total.devise"><span>Achats · {{ total.devise }}</span><strong>{{ formatMoney(total.total) }}</strong><small>{{ total.count }} commande(s)</small></div>
      <div v-if="!totals.length"><span>Achats</span><strong>0</strong></div>
    </div>
    <div v-if="filtered.length">
      <div class="analytics-title"><h3>Évolution mensuelle</h3><label>Devise <select v-model="chartCurrency"><option v-for="currency in chartCurrencies" :key="currency">{{ currency }}</option></select></label></div>
      <p class="hint">12 mois au maximum · total transport inclus · cliquez sur un mois</p>
      <div class="month-chart" aria-label="Évolution des achats par mois">
        <button v-for="month in months" :key="month.month" type="button" class="month" :aria-label="month.month + ' : ' + formatMoney(month.total) + ' ' + selectedCurrency" :aria-pressed="selectedMonth===month.month" @click="selectedMonth=month.month">
          <div class="bar-track"><div class="bar" :class="{active:selectedMonth===month.month}" :style="{height:month.total>0?Math.max(4,Math.min(100,month.total/maxTotal*100))+'%':'0%'}"></div></div>
          <span>{{ month.month.slice(5) }}/{{ month.month.slice(2,4) }}</span>
        </button>
      </div>
      <p v-if="activeMonth" class="month-detail"><strong>{{ activeMonth.month }}</strong> : {{ formatMoney(activeMonth.total) }} {{ selectedCurrency }} · {{ activeMonth.count }} commande(s)</p>
      <h3>Principaux fournisseurs · {{ selectedCurrency }}</h3>
      <div v-for="supplier in ranking.slice(0,5)" :key="supplier.id" class="rank">
        <div><span>{{ supplier.name }}</span><strong>{{ formatMoney(supplier.total) }}</strong></div>
        <div class="rank-track"><div :style="{width:Math.max(0,supplier.total/(ranking[0]?.total||1)*100)+'%'}"></div></div>
      </div>
      <h3>Suivi des commandes</h3>
      <div class="status-grid">
        <div v-for="item in statusCounts" :key="item.name"><small>{{ item.name }}</small><strong>{{ item.count }}</strong></div>
      </div>
    </div>
    <p v-else class="hint">Aucune commande active pour ces filtres.</p>
    <ion-button expand="block" fill="outline" @click="$emit('reports',filters)">Ouvrir les rapports et exporter</ion-button>
  </section>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { IonButton } from '@ionic/vue';
import PurchaseFilters from './PurchaseFilters.vue';
import { emptyPurchaseFilters, filterPurchases, monthTotals, supplierRanking, formatMoney, STATUS_LABELS, type PurchaseFilters as FilterValues } from '@/services/purchase-analytics';
import { summarizeOrders } from '@/services/order-filters';
const props=defineProps<{orders:any[];suppliers:any[]}>();
defineEmits<{(e:'reports',f:FilterValues):void}>();
const filters=ref(emptyPurchaseFilters());
const currencies=computed(()=>[...new Set(props.orders.map(o=>String(o.devise??'')).filter(Boolean))].sort());
const filtered=computed(()=>filterPurchases(props.orders,filters.value));
const totals=computed(()=>summarizeOrders(filtered.value));
const chartCurrencies=computed(()=>totals.value.map(t=>t.devise));
const chartCurrency=ref('');
const selectedCurrency=computed(()=>chartCurrencies.value.includes(chartCurrency.value)?chartCurrency.value:chartCurrencies.value[0]??'');
const months=computed(()=>monthTotals(filtered.value,selectedCurrency.value,filters.value));
const maxTotal=computed(()=>Math.max(1,...months.value.map(m=>m.total)));
const selectedMonth=ref('');
watch(months,list=>{ if (!list.some(m=>m.month===selectedMonth.value)) selectedMonth.value=list.at(-1)?.month??''; },{immediate:true});
const activeMonth=computed(()=>months.value.find(m=>m.month===selectedMonth.value));
const ranking=computed(()=>supplierRanking(filtered.value,props.suppliers,selectedCurrency.value));
const statusCounts=computed(()=>Object.entries(STATUS_LABELS).map(([id,name])=>({name,count:filtered.value.filter(o=>o.statut===id).length})));
</script>
<style scoped>
.analytics{display:grid;gap:14px}.analytics h3{font-size:15px;font-weight:700;margin:8px 0}.analytics-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(112px,1fr));gap:8px}
.analytics-kpis>div,.status-grid>div{background:var(--ion-color-light);padding:10px;border-radius:10px;display:flex;flex-direction:column;min-width:0;gap:4px}
.analytics-kpis span,.status-grid small{font-size:12px}.analytics-kpis strong{font-size:18px;overflow-wrap:anywhere}.analytics-kpis small{font-size:11px}
.analytics-title{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}.analytics-title select{background:var(--ion-background-color);color:var(--ion-text-color);border:1px solid var(--ion-color-medium);border-radius:8px;padding:8px}
.hint{font-size:12px;color:var(--ion-color-medium);margin:0}.month-chart{display:flex;gap:6px;overflow:auto;padding:10px 2px;align-items:end}
.month{flex:1 0 38px;min-width:38px;background:transparent;padding:0;color:var(--ion-text-color);display:grid;gap:5px;font-size:10px;text-align:center}.bar-track{height:130px;position:relative;border-radius:6px;background:var(--ion-color-light)}
.bar{position:absolute;bottom:0;width:100%;background:var(--ion-color-primary);border-radius:6px;opacity:.65}.bar.active{opacity:1;outline:2px solid var(--ion-color-primary)}
.month-detail{font-size:13px;margin:4px 0 16px}.rank{padding:6px 0}.rank>div:first-child{display:flex;justify-content:space-between;gap:10px;font-size:13px}.rank>div:first-child span{overflow-wrap:anywhere}
.rank-track{background:var(--ion-color-light);height:7px;border-radius:5px;overflow:hidden;margin-top:5px}.rank-track>div{height:100%;background:var(--ion-color-primary)}
.status-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(86px,1fr));gap:5px}.status-grid strong{font-size:18px}
</style>
