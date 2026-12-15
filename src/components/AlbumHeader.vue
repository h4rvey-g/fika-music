<script setup lang="ts">
import { onBeforeUnmount } from "vue";
import { ChevronRight, Disc3, Info, Play } from "@lucide/vue";
import type { AlbumCoverResult, LibraryAlbumGroup } from "../generated/bindings";
import { t } from "../i18n";

defineProps<{
  group: Pick<LibraryAlbumGroup, "title" | "albumArtist" | "isUngrouped" | "year">;
  cover?: AlbumCoverResult | null;
  url?: string | null;
  loading: boolean;
  collapsed: boolean;
  selected: boolean;
  width: number;
}>();
const emit = defineEmits<{
  toggle: [];
  play: [];
  review: [];
  filter: [field: "album" | "albumArtist", value: string];
}>();

// Let double-click play the album before a single click changes the search results.
let timer: ReturnType<typeof setTimeout> | undefined;
function filter(event: MouseEvent, field: "album" | "albumArtist", value: string) {
  if (event.shiftKey || event.ctrlKey || event.metaKey) return;
  event.stopPropagation();
  clearTimeout(timer);
  if (!event.detail) emit("filter", field, value);
  else if (event.detail === 1) timer = setTimeout(() => emit("filter", field, value), 300);
}
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <div @keydown.enter.stop class="sticky left-0 flex h-full min-w-0 shrink-0 items-stretch" :style="{ width: width ? `${width}px` : '100%' }">
    <button
      class="grid w-7 shrink-0 place-items-center" type="button"
      :aria-expanded="!collapsed" :aria-label="collapsed ? t('Expand album') : t('Collapse album')"
      @click.stop="emit('toggle')" @dblclick.stop
    >
      <ChevronRight class="transition-transform" :class="{ 'rotate-90': !collapsed }" :size="16" aria-hidden="true" />
    </button>
    <button
      class="group/cover relative m-1 grid aspect-square shrink-0 place-items-center overflow-hidden rounded-lg bg-base-300 text-base-content"
      type="button" :aria-label="t('Play {title}', { title: group.title || t('Ungrouped tracks') })"
      :title="cover?.message || t('Play album group')" @click.stop="$event.detail < 2 && emit('play')" @dblclick.stop
    >
      <img v-if="url" class="absolute size-full object-cover" :src="url" :alt="t('{title} cover', { title: group.title || t('Ungrouped tracks') })" />
      <div v-else-if="loading" class="skeleton absolute size-full" :aria-label="t('Loading album cover')"></div>
      <Disc3 v-else class="size-1/2" :stroke-width="1.25" aria-hidden="true" />
      <span class="absolute inset-0 grid place-items-center bg-black/50 text-white opacity-0 transition-opacity group-hover/cover:opacity-100 group-focus-visible/cover:opacity-100">
        <Play :size="20" fill="currentColor" aria-hidden="true" />
      </span>
    </button>
    <div class="flex min-w-0 flex-1 flex-col justify-center px-3">
      <div class="flex min-w-0 items-center gap-2">
        <button v-if="group.title" type="button" class="truncate text-sm font-semibold hover:underline" :title="group.title" @click="filter($event, 'album', group.title)">{{ group.title }}</button>
        <span v-else class="truncate text-sm font-semibold">{{ t('Ungrouped tracks') }}</span>
        <span v-if="cover?.failedTracks" class="shrink-0 text-warning" :title="cover.message || t('Some album files could not be updated')">
          {{ t('{count} failed', { count: cover.failedTracks }) }}
        </span>
        <span v-else-if="cover?.status === 'failed'" class="shrink-0 text-error" :title="cover.message || t('Album cover lookup failed')">{{ t('Cover failed') }}</span>
        <button v-if="cover?.status === 'needsReview'" class="btn btn-square btn-ghost btn-xs shrink-0" type="button" :aria-label="t('Review album cover matches')" :title="t('Review cover matches')" @click.stop="emit('review')" @dblclick.stop>
          <Info :size="16" aria-hidden="true" />
        </button>
        <span v-if="group.year" class="ml-auto shrink-0 tabular-nums" :class="selected ? 'text-neutral-content' : 'text-muted'">{{ group.year }}</span>
      </div>
      <div class="mt-0.5 truncate" :class="selected ? 'text-neutral-content' : 'text-muted'">
        <button v-if="group.albumArtist" type="button" class="block max-w-full truncate hover:underline" :title="group.albumArtist" @click="filter($event, 'albumArtist', group.albumArtist)">{{ group.albumArtist }}</button>
        <template v-else>{{ group.isUngrouped ? t('Missing album metadata') : t('Unknown artist') }}</template>
      </div>
    </div>
  </div>
</template>
