<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { t } from "../i18n";

const props = defineProps<{
  audio: HTMLAudioElement | null;
  position: number;
  duration: number;
  shortcuts?: string;
}>();
const emit = defineEmits<{ seek: [position: number] }>();
const hover = ref<number | null>(null);
const pending = ref<number | null>(null);
const buffered = ref<{ left: string; width: string }[]>([]);
const position = computed(() => pending.value ?? props.position);
const preview = computed(() => pending.value ?? hover.value);

function time(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function percent(seconds: number) {
  return `${props.duration ? Math.min(100, Math.max(0, seconds / props.duration * 100)) : 0}%`;
}

watch([() => props.audio, () => props.duration], ([audio, duration], _, onCleanup) => {
  pending.value = hover.value = null;
  buffered.value = [];
  if (!audio || !duration) return;
  const update = () => {
    const ranges = audio.buffered;
    buffered.value = Array.from({ length: ranges.length }, (_, i) => ({
      left: percent(ranges.start(i)),
      width: percent(ranges.end(i) - ranges.start(i)),
    }));
  };
  update();
  audio.addEventListener("progress", update);
  onCleanup(() => audio.removeEventListener("progress", update));
}, { immediate: true });

function previewTime(event: PointerEvent) {
  if (!props.duration || event.pointerType === "touch") return;
  const { left, width } = (event.currentTarget as HTMLElement).getBoundingClientRect();
  hover.value = props.duration * Math.min(1, Math.max(0, (event.clientX - left) / width));
}

function commit(event: Event) {
  emit("seek", (event.currentTarget as HTMLInputElement).valueAsNumber);
  pending.value = null;
}
</script>

<template>
  <div class="flex min-w-0 items-center gap-2 text-xs tabular-nums text-muted">
    <span class="hidden min-w-9 text-right sm:block">{{ time(position) }}</span>
    <div class="group relative flex h-7 min-w-0 flex-1 items-center rounded focus-within:outline-2 focus-within:outline-primary/60" @pointermove="previewTime" @pointerleave="hover = null">
      <div class="relative h-1 w-full rounded-full bg-base-content/10 transition-[height] group-hover:h-1.5 group-focus-within:h-1.5" aria-hidden="true">
        <span v-for="range in buffered" :key="range.left" class="absolute h-full rounded-full bg-base-content/20" :style="range"></span>
        <span class="absolute h-full rounded-full bg-primary" :style="{ width: percent(position) }"></span>
        <span v-if="duration" class="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary transition-transform group-hover:scale-125" :style="{ left: percent(position) }"></span>
      </div>
      <span v-if="preview !== null" class="pointer-events-none absolute bottom-full z-10 -translate-x-1/2 rounded bg-neutral px-2 py-1 text-neutral-content shadow" :style="{ left: `clamp(1rem, ${percent(preview)}, 100% - 1rem)` }" aria-hidden="true">{{ time(preview) }}</span>
      <input
        class="range absolute inset-y-0 -left-1.5 h-full w-[calc(100%+0.75rem)] cursor-pointer opacity-0 [--range-thumb-size:0.75rem]"
        type="range" min="0" :max="duration || 1" step="0.1"
        :value="position" :disabled="!audio || !duration"
        :aria-label="t('Seek playback')" :aria-keyshortcuts="shortcuts"
        :aria-valuetext="t('{position} of {duration}', { position: time(position), duration: time(duration) })"
        @input="pending = ($event.target as HTMLInputElement).valueAsNumber"
        @change="commit" @pointercancel="pending = null" @blur="pending = null"
      />
    </div>
    <span class="hidden min-w-9 sm:block">{{ time(duration) }}</span>
  </div>
</template>
