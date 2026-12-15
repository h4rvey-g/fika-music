<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { Disc3, ImagePlus, Maximize2, RefreshCw, Search, Settings } from "@lucide/vue";
import type { ResolvedLyrics } from "../generated/bindings";
import {
  DEFAULT_NOW_PLAYING_LYRICS_PREFERENCES,
  nowPlayingLyricsColor,
  nowPlayingLyricsFontFamily,
  type NowPlayingLyricsPreferences,
} from "../lib/now-playing-lyrics";
import { viewportMenuPosition } from "../lib/viewport-layout";
import { t } from "../i18n";

const props = withDefaults(defineProps<{
  title: string;
  subtitle: string;
  coverUrl: string | null;
  lyrics: ResolvedLyrics | null;
  lyricsLoading: boolean;
  lyricsError: string | null;
  playbackPosition: number;
  canRetry: boolean;
  fillHeight?: boolean;
  immersive?: boolean;
  hasTrack?: boolean;
  canChangeCover?: boolean;
  lyricsPreferences?: NowPlayingLyricsPreferences;
}>(), {
  fillHeight: false,
  lyricsPreferences: () => ({ ...DEFAULT_NOW_PLAYING_LYRICS_PREFERENCES }),
});

const emit = defineEmits<{
  retryLyrics: [];
  expand: [];
  coverAction: [action: "view" | "change" | "search"];
  seekPlayback: [position: number];
  openLyricsSettings: [];
}>();

const lyricsViewport = ref<HTMLElement | null>(null);
const isDraggingLyrics = ref(false);
const draggedLyricIndex = ref(-1);
const lyricsContextMenu = ref<{ x: number; y: number } | null>(null);
const lyricsRetryMenuAction = ref<HTMLButtonElement | null>(null);
const lyricsAppearanceMenuAction = ref<HTMLButtonElement | null>(null);

interface LyricDragState {
  pointerId: number;
  startY: number;
  startScrollTop: number;
}

let lyricDragState: LyricDragState | null = null;

const canDragLyrics = computed(() =>
  Boolean(
    props.lyrics?.isSynced
      && props.lyrics.lines.some((line) => line.startMs !== null),
  ),
);

const activeLyricIndex = computed(() => {
  if (!props.lyrics?.isSynced) {
    return -1;
  }

  const positionMs = props.playbackPosition * 1_000;
  for (let index = props.lyrics.lines.length - 1; index >= 0; index -= 1) {
    const startMs = props.lyrics.lines[index].startMs;
    if (startMs !== null && startMs <= positionMs) {
      return index;
    }
  }
  return -1;
});

const displayedLyricIndex = computed(() =>
  isDraggingLyrics.value ? draggedLyricIndex.value : activeLyricIndex.value,
);

const draggedLyricTimeLabel = computed(() => {
  const startMs = props.lyrics?.lines[draggedLyricIndex.value]?.startMs;
  if (startMs === null || startMs === undefined) {
    return null;
  }

  const totalSeconds = Math.floor(Math.max(0, startMs) / 1_000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
});

const lyricsTextStyle = computed(() => ({
  fontFamily: nowPlayingLyricsFontFamily(props.lyricsPreferences.font),
  textAlign: props.lyricsPreferences.alignment,
}));

function closestLyricIndexToViewportCenter(viewport: HTMLElement) {
  if (!props.lyrics) {
    return -1;
  }

  const viewportCenter = viewport.scrollTop + viewport.clientHeight / 2;
  let closestIndex = -1;
  let closestDistance = Number.POSITIVE_INFINITY;

  props.lyrics.lines.forEach((line, index) => {
    if (line.startMs === null) {
      return;
    }
    const element = viewport.querySelector<HTMLElement>(`[data-lyric-index="${index}"]`);
    if (!element) {
      return;
    }
    const lineCenter = element.offsetTop + element.offsetHeight / 2;
    const distance = Math.abs(lineCenter - viewportCenter);
    if (distance < closestDistance) {
      closestDistance = distance;
      closestIndex = index;
    }
  });

  return closestIndex;
}

function releaseLyricPointer(viewport: HTMLElement, pointerId: number) {
  if (viewport.hasPointerCapture?.(pointerId)) {
    viewport.releasePointerCapture(pointerId);
  }
}

function resetLyricDrag() {
  const dragState = lyricDragState;
  const viewport = lyricsViewport.value;
  lyricDragState = null;
  isDraggingLyrics.value = false;
  draggedLyricIndex.value = -1;
  if (dragState && viewport) {
    releaseLyricPointer(viewport, dragState.pointerId);
  }
}

function lyricLineStyle(index: number) {
  const active = index === displayedLyricIndex.value;
  const preferences = props.lyricsPreferences;
  const size = props.immersive ? preferences.fontSize * 1.5 : preferences.fontSize;
  return {
    color: nowPlayingLyricsColor(
      active ? preferences.activeColor : preferences.inactiveColor,
    ),
    fontSize: `${size}px`,
    fontWeight: active ? preferences.activeFontWeight : 400,
    lineHeight: `${Math.max(24, Math.round(size * 1.4))}px`,
    opacity: active ? 1 : preferences.inactiveOpacity,
    paddingBlock: `${preferences.lineGap / 2}px`,
  };
}

function closeLyricsContextMenu() {
  lyricsContextMenu.value = null;
}

function openLyricsContextMenu(event: MouseEvent) {
  resetLyricDrag();
  const width = 224;
  const height = props.canRetry ? 80 : 48;
  lyricsContextMenu.value = viewportMenuPosition(event.clientX, event.clientY, width, height);
  void nextTick(() => {
    const action = props.canRetry && !props.lyricsLoading
      ? lyricsRetryMenuAction.value
      : lyricsAppearanceMenuAction.value;
    action?.focus();
  });
}

function retryLyrics() {
  closeLyricsContextMenu();
  emit("retryLyrics");
}

function openLyricsAppearanceSettings() {
  closeLyricsContextMenu();
  emit("openLyricsSettings");
}

function startLyricDrag(event: PointerEvent) {
  if (!canDragLyrics.value || event.isPrimary === false || event.button !== 0) {
    return;
  }

  const viewport = event.currentTarget as HTMLElement;
  lyricDragState = {
    pointerId: event.pointerId,
    startY: event.clientY,
    startScrollTop: viewport.scrollTop,
  };
  viewport.setPointerCapture?.(event.pointerId);
}

function moveLyricDrag(event: PointerEvent) {
  const dragState = lyricDragState;
  if (!dragState || event.pointerId !== dragState.pointerId) {
    return;
  }

  const deltaY = event.clientY - dragState.startY;
  if (!isDraggingLyrics.value && Math.abs(deltaY) < 4) {
    return;
  }

  event.preventDefault();
  const viewport = event.currentTarget as HTMLElement;
  const maxScrollTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
  viewport.scrollTop = Math.min(
    maxScrollTop,
    Math.max(0, dragState.startScrollTop - deltaY),
  );
  isDraggingLyrics.value = true;
  draggedLyricIndex.value = closestLyricIndexToViewportCenter(viewport);
}

function finishLyricDrag(event: PointerEvent) {
  const dragState = lyricDragState;
  if (!dragState || event.pointerId !== dragState.pointerId) {
    return;
  }

  const targetIndex = isDraggingLyrics.value ? draggedLyricIndex.value : -1;
  resetLyricDrag();
  if (targetIndex < 0) {
    return;
  }

  const startMs = props.lyrics?.lines[targetIndex]?.startMs;
  if (startMs !== null && startMs !== undefined) {
    emit("seekPlayback", startMs / 1_000);
  }
}

watch(
  () => props.lyrics,
  async () => {
    closeLyricsContextMenu();
    resetLyricDrag();
    await nextTick();
    if (lyricsViewport.value) {
      lyricsViewport.value.scrollTop = 0;
    }
  },
);

watch(activeLyricIndex, async (_, previous) => {
  await nextTick();
  centerActiveLine(previous === undefined ? "instant" : "smooth");
}, { immediate: true });

watch(lyricsViewport, (viewport, _, onCleanup) => {
  if (!viewport || typeof ResizeObserver === "undefined") return;
  const observer = new ResizeObserver(() => centerActiveLine("instant"));
  observer.observe(viewport);
  onCleanup(() => observer.disconnect());
});

function centerActiveLine(behavior: ScrollBehavior) {
  const index = activeLyricIndex.value;
  if (index < 0 || lyricDragState) return;
  const viewport = lyricsViewport.value;
  const activeLine = viewport?.querySelector<HTMLElement>(
    `[data-lyric-index="${index}"]`,
  );
  if (!viewport || !activeLine) {
    return;
  }
  const top = Math.max(
    0,
    activeLine.offsetTop - (viewport.clientHeight - activeLine.offsetHeight) / 2,
  );
  if (typeof viewport.scrollTo === "function") {
    viewport.scrollTo({ top, behavior });
  } else {
    viewport.scrollTop = top;
  }
}
</script>

<template>
  <section
    class="relative isolate flex min-h-0 min-w-0 flex-col overflow-hidden"
    :class="immersive
      ? 'h-full items-center justify-center gap-4 px-5 py-4 md:flex-row md:gap-[6vw] md:px-[8vw] md:py-[7vh]'
      : ['rounded-lg bg-base-100', fillHeight ? 'h-full' : 'h-[36rem]']"
    :aria-label="t('Now playing details')"
  >
    <img v-if="coverUrl && immersive" :src="coverUrl" alt="" class="pointer-events-none absolute inset-0 -z-10 size-full scale-125 object-cover opacity-30 blur-3xl" />
    <div :class="immersive ? 'flex w-full min-w-0 shrink-0 flex-col items-center gap-3 md:w-[38%] md:max-w-lg md:items-start md:gap-6' : 'shrink-0 p-4 pb-3'">
      <div
        class="group relative aspect-square max-w-full rounded-xl shadow-lg"
        :class="immersive ? 'w-[min(54vw,29dvh)] md:w-[min(100%,56dvh)]' : 'mx-auto w-[min(100%,34dvh)]'"
      >
        <button
          type="button"
          class="grid size-full place-items-center overflow-hidden rounded-xl bg-base-200 enabled:cursor-pointer"
          :disabled="immersive ? !coverUrl : !hasTrack"
          :aria-label="immersive ? t('View original cover') : t('Open immersive player')"
          @click="immersive ? emit('coverAction', 'view') : emit('expand')"
        >
          <img v-if="coverUrl" class="size-full object-cover" :src="coverUrl" :alt="t('{title} cover', { title })" />
          <span v-else class="grid size-full place-items-center bg-linear-to-br from-primary/20 via-base-200 to-secondary/20 text-base-content/35">
            <Disc3 class="size-2/5" :stroke-width="0.7" aria-hidden="true" />
          </span>
        </button>
        <div
          v-if="canChangeCover || (coverUrl && !immersive)"
          class="absolute right-2 bottom-2 flex gap-1 rounded-full bg-base-100/95 p-1 shadow-sm transition-opacity pointer-fine:opacity-0 group-focus-within:opacity-100! group-hover:opacity-100!"
        >
          <button v-if="canChangeCover" type="button" class="btn btn-circle btn-ghost btn-sm" :aria-label="t('Change cover')" :title="t('Change cover')" @click="emit('coverAction', 'change')">
            <ImagePlus :size="16" />
          </button>
          <button v-if="canChangeCover" type="button" class="btn btn-circle btn-ghost btn-sm" :aria-label="t('Search for cover')" :title="t('Search for cover')" @click="emit('coverAction', 'search')">
            <Search :size="16" />
          </button>
          <button v-if="coverUrl && !immersive" type="button" class="btn btn-circle btn-ghost btn-sm" :aria-label="t('View original cover')" :title="t('View original cover')" @click="emit('coverAction', 'view')">
            <Maximize2 :size="16" />
          </button>
        </div>
      </div>
      <div class="w-full min-w-0" :class="immersive ? 'text-center md:text-left' : 'mt-4'">
        <div class="truncate font-semibold" :class="immersive ? 'text-xl md:text-3xl' : 'text-sm'" :title="title">{{ title }}</div>
        <div class="mt-0.5 truncate text-muted" :class="immersive ? 'text-sm md:mt-2 md:text-lg' : 'text-xs'" :title="subtitle">{{ subtitle }}</div>
      </div>
    </div>

    <div
      class="relative min-h-0 min-w-0 flex-1"
      :class="[
        immersive ? 'w-full md:h-full md:max-w-2xl' : 'h-64',
        { 'mask-[linear-gradient(transparent,black_12%,black_88%,transparent)]': immersive && canDragLyrics },
      ]"
    >
      <div
        ref="lyricsViewport"
        class="relative h-full overflow-y-auto px-4 text-center [container-type:size]"
        :class="[
          canDragLyrics ? 'cursor-grab touch-none select-none' : 'scroll-smooth',
          isDraggingLyrics ? 'cursor-grabbing scroll-auto' : '',
        ]"
        data-testid="lyrics-viewport"
        :data-seeking="isDraggingLyrics || undefined"
        aria-live="polite"
        @contextmenu.prevent.stop="openLyricsContextMenu"
        @pointerdown="startLyricDrag"
        @pointermove="moveLyricDrag"
        @pointerup="finishLyricDrag"
        @pointercancel="resetLyricDrag"
      >
        <div
          v-if="lyricsLoading"
          class="flex h-full items-center justify-center gap-2 text-sm text-muted"
          role="status"
        >
          <RefreshCw class="animate-spin" :size="16" aria-hidden="true" />
          {{ t("Loading lyrics") }}
        </div>

        <div
          v-else-if="lyricsError"
          class="grid h-full place-items-center text-sm text-error"
          role="alert"
        >
          <p class="max-w-56">{{ lyricsError }}</p>
        </div>

        <div
          v-else-if="!lyrics?.lines.length"
          class="grid h-full place-items-center text-sm text-muted"
        >
          {{ t("No lyrics available") }}
        </div>

        <div
          v-else
          class="min-h-full"
          :class="canDragLyrics ? 'py-[calc(50cqh-1.25rem)]' : 'py-4'"
          :style="lyricsTextStyle"
          data-testid="lyric-lines"
        >
          <p
            v-for="(line, index) in lyrics.lines"
            :key="`${line.startMs ?? 'plain'}-${index}`"
            class="break-words whitespace-pre-line transition-colors duration-200"
            :style="lyricLineStyle(index)"
            :data-lyric-index="index"
            :data-active="index === displayedLyricIndex || undefined"
          >
            {{ line.text }}
          </p>
        </div>
      </div>

      <div
        v-if="isDraggingLyrics"
        class="pointer-events-none absolute inset-x-4 top-1/2 flex -translate-y-1/2 items-center gap-2"
        data-testid="lyric-seek-guide"
      >
        <span class="h-px min-w-0 flex-1 bg-base-content/20" aria-hidden="true" />
        <output
          v-if="draggedLyricTimeLabel"
          class="bg-base-100 px-1 text-xs tabular-nums text-muted"
          data-testid="lyric-seek-time"
        >
          {{ draggedLyricTimeLabel }}
        </output>
      </div>
    </div>

    <Teleport to="body">
      <div
        v-if="lyricsContextMenu"
        class="fixed inset-0 z-40"
        data-lyrics-context-backdrop
        aria-hidden="true"
        @pointerdown="closeLyricsContextMenu"
        @contextmenu.prevent="closeLyricsContextMenu"
      ></div>
      <ul
        v-if="lyricsContextMenu"
        class="menu menu-sm viewport-menu fixed z-50 w-56 rounded border border-base-300 bg-base-100 p-2 text-base-content shadow-xl"
        :style="{
          left: `${lyricsContextMenu.x}px`,
          top: `${lyricsContextMenu.y}px`,
        }"
        data-lyrics-context-menu
        :aria-label="t('Lyrics actions')"
        @keydown.esc.stop.prevent="closeLyricsContextMenu"
      >
        <li v-if="canRetry">
          <button
            ref="lyricsRetryMenuAction"
            type="button"
            :disabled="lyricsLoading"
            @click="retryLyrics"
          >
            <RefreshCw
              :class="{ 'animate-spin': lyricsLoading }"
              :size="16"
              aria-hidden="true"
            />
            {{ t("Retry lyrics") }}
          </button>
        </li>
        <li>
          <button
            ref="lyricsAppearanceMenuAction"
            type="button"
            @click="openLyricsAppearanceSettings"
          >
            <Settings :size="16" aria-hidden="true" />
            {{ t("Lyrics appearance") }}
          </button>
        </li>
      </ul>
    </Teleport>
  </section>
</template>
