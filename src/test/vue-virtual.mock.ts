import { ref } from "vue";
import { vi } from "vitest";

type VirtualizerOptions = {
  value: {
    count: number;
    estimateSize: () => number;
  };
};

export const virtualizerMocks = {
  firstIndex: ref(0),
  measure: vi.fn(),
  scrollToIndex: vi.fn(),
};

export function useVirtualizer(options: VirtualizerOptions) {
  return ref({
    getVirtualItems: () =>
      Array.from({ length: Math.min(Math.max(0, options.value.count - virtualizerMocks.firstIndex.value), 20) }, (_, offset) => {
        const index = virtualizerMocks.firstIndex.value + offset;
        const size = options.value.estimateSize();
        return { index, key: index, start: index * size, size, end: (index + 1) * size, lane: 0 };
      }),
    getTotalSize: () => options.value.count * options.value.estimateSize(),
    measure: virtualizerMocks.measure,
    scrollToIndex: virtualizerMocks.scrollToIndex,
  });
}
