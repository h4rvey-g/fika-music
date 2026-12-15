<script setup lang="ts">
import { ref } from "vue";
import { ChevronsDownUp, ChevronsUpDown, Rows3 } from "@lucide/vue";
import { t } from "../i18n";
import { densities } from "../composables/use-workspace-layout";

const height = defineModel<number>({ required: true });
const emit = defineEmits<{ collapse: [collapsed: boolean] }>();
const menu = ref<HTMLDetailsElement>();
function close() {
  if (menu.value) menu.value.open = false;
}
</script>

<template>
  <details ref="menu" class="dropdown dropdown-end" @keydown.esc="close" @focusout="!menu?.contains($event.relatedTarget as Node | null) && close()">
    <summary class="btn btn-ghost btn-square btn-sm" :aria-label="t('List options')" :title="t('List options')">
      <Rows3 :size="16" aria-hidden="true" />
    </summary>
    <ul class="menu dropdown-content z-50 mt-1 w-48 rounded-box border border-base-300 bg-base-100 p-2 shadow-lg" @click="close">
      <li><button type="button" @click="emit('collapse', true)"><ChevronsDownUp :size="16" />{{ t('Collapse all albums') }}</button></li>
      <li><button type="button" @click="emit('collapse', false)"><ChevronsUpDown :size="16" />{{ t('Expand all albums') }}</button></li>
      <li class="menu-title">{{ t('List density') }}</li>
      <li v-for="(size, index) in densities" :key="size">
        <button type="button" :aria-pressed="height === size" :class="{ 'menu-active': height === size }" @click="height = size">
          {{ t(['Compact', 'Standard', 'Comfortable'][index]) }}
        </button>
      </li>
    </ul>
  </details>
</template>
