<template>
  <div class="filter-grid">
    <label>Du<input type="date" :value="modelValue.from" @change="update('from',$event)" /></label>
    <label>Au<input type="date" :value="modelValue.to" @change="update('to',$event)" /></label>
    <label>Fournisseur<select :value="modelValue.supplier" @change="update('supplier',$event)">
      <option value="">Tous</option><option v-for="s in sortedSuppliers" :key="s.id" :value="s.id">{{ s.nom }}</option>
    </select></label>
    <label>Statut<select :value="modelValue.status" @change="update('status',$event)">
      <option value="">Tous</option><option v-for="(name,id) in STATUS_LABELS" :key="id" :value="id">{{ name }}</option>
    </select></label>
    <label>Devise<select :value="modelValue.currency" @change="update('currency',$event)">
      <option value="">Toutes</option><option v-for="currency in currencies" :key="currency">{{ currency }}</option>
    </select></label>
    <label v-if="withSearch">N° commande<input type="search" :value="modelValue.search" placeholder="Rechercher" @input="update('search',$event)" /></label>
  </div>
  <p v-if="modelValue.from && modelValue.to && modelValue.from > modelValue.to" class="filter-error" role="alert">La date de début doit précéder la date de fin.</p>
  <div class="presets">
    <button type="button" @click="period(1)">Ce mois</button>
    <button type="button" @click="period(6)">6 derniers mois</button>
    <button type="button" @click="reset">Tous / réinitialiser</button>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue';
import { emptyPurchaseFilters, monthRange, STATUS_LABELS, type PurchaseFilters } from '@/services/purchase-analytics';
const props=defineProps<{modelValue:PurchaseFilters;suppliers:any[];currencies:string[];withSearch?:boolean}>();
const emit=defineEmits<{(e:'update:modelValue',v:PurchaseFilters):void}>();
const sortedSuppliers=computed(()=>[...props.suppliers].sort((a,b)=>String(a.nom).localeCompare(String(b.nom),'fr')));
const update=(key:keyof PurchaseFilters,e:Event)=>emit('update:modelValue',{...props.modelValue,[key]:(e.target as HTMLInputElement).value});
const period=(months:number)=>emit('update:modelValue',{...props.modelValue,...monthRange(months)});
const reset=()=>emit('update:modelValue',emptyPurchaseFilters());
</script>
<style scoped>
.filter-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:end}
label{display:grid;gap:4px;min-width:0;font-size:12px;font-weight:600;color:var(--ion-text-color)}
input,select{width:100%;min-width:0;min-height:44px;border:1px solid var(--ion-color-medium);border-radius:9px;padding:8px;background:var(--ion-background-color,#fff);color:var(--ion-text-color,#111);font-size:14px}
.presets{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
button{border-radius:8px;min-height:36px;padding:7px 10px;background:var(--ion-color-light);color:var(--ion-text-color,#111);font-size:12px}
.filter-error{color:var(--ion-color-danger);margin-top:8px}
@media(min-width:780px){.filter-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
</style>
