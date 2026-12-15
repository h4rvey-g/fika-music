<script setup lang="ts">
const props = defineProps<{ label: string; min: number; max: number; reverse?: boolean }>();
const width = defineModel<number>({ required: true });
let startX = 0;
let startWidth = 0;

function start(event: PointerEvent) {
  if (event.button !== 0) return;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  startX = event.clientX;
  startWidth = width.value;
}

function move(event: PointerEvent) {
  if (!(event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) return;
  resize(event.clientX - startX, startWidth);
}

function resize(delta: number, initial = width.value) {
  width.value = Math.round(Math.max(props.min, Math.min(props.max, initial + (props.reverse ? -delta : delta))));
}
</script>

<template>
  <div
    role="separator"
    aria-orientation="vertical"
    :aria-label="label"
    :aria-valuenow="width"
    :aria-valuemin="min"
    :aria-valuemax="max"
    tabindex="0"
    class="absolute inset-y-0 z-20 w-2 cursor-col-resize touch-none select-none rounded hover:bg-primary/20 focus-visible:bg-primary/30 focus-visible:outline-primary"
    @pointerdown="start"
    @pointermove="move"
    @keydown.left.prevent="resize(-12)"
    @keydown.right.prevent="resize(12)"
  ></div>
</template>
