<script setup lang="ts">
import { ref } from "vue";

const props = defineProps<{ label: string; min: number; max: number; reverse?: boolean }>();
const width = defineModel<number>({ required: true });
const dragging = ref(false);
let startX = 0;
let startWidth = 0;

function start(event: PointerEvent) {
  if (event.button !== 0 || event.isPrimary === false || dragging.value) return;
  event.preventDefault();
  const handle = event.currentTarget as HTMLElement;
  handle.setPointerCapture(event.pointerId);
  dragging.value = true;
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
    :data-resizing-panel="dragging ? '' : undefined"
    class="absolute inset-y-0 z-20 w-2 cursor-col-resize touch-none select-none rounded hover:bg-primary/20 focus-visible:bg-primary/30 focus-visible:outline-primary"
    @pointerdown="start"
    @pointermove="move"
    @lostpointercapture="dragging = false"
    @keydown.left.prevent="resize(-12)"
    @keydown.right.prevent="resize(12)"
  ></div>
</template>
