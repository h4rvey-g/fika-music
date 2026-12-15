import { computed, inject, provide, reactive, ref, watch, type InjectionKey, type Ref } from "vue";
import type { LibraryTextField, LibrarySortField, LibrarySortDirection } from "../generated/bindings";
import { DEFAULT_LIBRARY_PREFERENCES, type LibraryColumnPreference } from "../lib/library-preferences";

const storageKey = "fika.workspace.v1";
export const densities = [28, 36, 44] as const;
const defaults = { sidebar: 240, panel: 320, compact: false, hidePanel: false, rowHeight: 36 };
const layoutKey: InjectionKey<typeof defaults> = Symbol("workspace");

export function useWorkspaceLayout() {
  const layout = reactive({ ...defaults });
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    if (saved.sidebar >= 192 && saved.sidebar <= 360 && Number.isInteger(saved.sidebar)) layout.sidebar = saved.sidebar;
    if (saved.panel >= 240 && saved.panel <= 480 && Number.isInteger(saved.panel)) layout.panel = saved.panel;
    if (densities.includes(saved.rowHeight)) layout.rowHeight = saved.rowHeight;
    layout.compact = saved.compact === true;
    layout.hidePanel = saved.hidePanel === true;
  } catch {
    // Storage may be unavailable in a private webview.
  }
  watch(layout, () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(layout));
    } catch {
      // Keep the current layout usable even when storage is full.
    }
  });
  provide(layoutKey, layout);
  return layout;
}

export function fitColumns(columns: LibraryColumnPreference[], width: number) {
  const visible = columns.filter((column) => column.visible).map((column) => ({ ...column }));
  if (!width) return visible;
  let overflow = visible.reduce((sum, column) => sum + column.width, 0) - width;
  for (const id of ["playCount", "rating", "trackNumber"]) {
    if (overflow <= 0) break;
    const index = visible.findIndex((column) => column.id === id);
    if (index >= 0 && visible.some((column) => column.id !== id && column.id !== "playing")) {
      overflow -= visible.splice(index, 1)[0].width;
    }
  }
  for (const id of ["artist", "title"]) {
    const column = visible.find((candidate) => candidate.id === id);
    if (column && overflow > 0) {
      const shrink = Math.min(overflow, Math.max(0, column.width - (id === "title" ? 100 : 80)));
      column.width -= shrink;
      overflow -= shrink;
    }
  }
  return visible;
}

export function useTrackLayout(viewport: Ref<HTMLElement | null>, columns: Ref<LibraryColumnPreference[]>) {
  const layout = inject(layoutKey, reactive({ ...defaults }));
  const rowHeight = computed(() => layout.rowHeight);
  const width = ref(0);
  watch(viewport, (element, _, onCleanup) => {
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth) width.value = element.clientWidth;
    });
    observer.observe(element);
    onCleanup(() => observer.disconnect());
  });
  const fittedColumns = computed(() => fitColumns(columns.value, width.value));
  const minimumTableWidth = computed(() => fittedColumns.value.reduce((sum, column) => sum + column.width, 0));
  const tableWidthStyle = computed(() => ({ width: `max(100%, ${minimumTableWidth.value}px)` }));
  const tableGridStyle = computed(() => ({
    ...tableWidthStyle.value,
    gridTemplateColumns: fittedColumns.value.map((column) => `${column.width}px`).join(" "),
  }));
  return { layout, rowHeight, width, fittedColumns, minimumTableWidth, tableWidthStyle, tableGridStyle };
}

export type CollectionViewState = {
  search: string;
  filter: LibraryTextField[] | null;
  fields: LibraryTextField[];
  sortField: LibrarySortField;
  sortDirection: LibrarySortDirection;
  temporarySort: boolean;
  selected: Set<string>;
  collapsed: Set<string>;
  scrollTop: number;
  scrollLeft: number;
};

export function useAlbumFilter(search: Ref<string>, fields: Ref<LibraryTextField[]>, initial: LibraryTextField[] | null = null) {
  const filter = ref(initial);
  const activeFields = computed(() => filter.value ?? fields.value);
  const customFields = computed(() => {
    const defaults = DEFAULT_LIBRARY_PREFERENCES.searchFields;
    return activeFields.value.length !== defaults.length || defaults.some((field) => !activeFields.value.includes(field));
  });
  function filterAlbum(field: "album" | "albumArtist", value: string) {
    filter.value = field === "album" ? [field] : [field, "artist"];
    search.value = value;
  }
  watch(search, (value) => {
    if (!value.trim()) filter.value = null;
  });
  return { filter, activeFields, customFields, filterAlbum };
}
