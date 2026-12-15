import { inject, provide, shallowRef, watch, type InjectionKey, type ShallowRef } from "vue";
import type { AlbumCoverResult } from "../generated/bindings";

type CoverChange = { groupId: string; url: string | null };
const changeKey: InjectionKey<ShallowRef<CoverChange | undefined>> = Symbol("cover-change");

export function provideCoverChanges() {
  const change = shallowRef<CoverChange>();
  provide(changeKey, change);
  return change;
}

export function useAlbumCovers(scheduleVisibleCovers: () => void) {
  const albumCovers = shallowRef(new Map<string, AlbumCoverResult>());
  const change = inject(changeKey, null);

  function setAlbumCover(result: AlbumCoverResult) {
    const next = new Map(albumCovers.value);
    if (next.get(result.groupId)?.status === "custom" && result.status !== "custom") return;
    next.delete(result.groupId);
    next.set(result.groupId, result);
    while (next.size > 96) {
      const oldest = next.keys().next().value;
      if (oldest === undefined) break;
      next.delete(oldest);
    }
    albumCovers.value = next;
  }

  function deleteAlbumCover(groupId: string) {
    const next = new Map(albumCovers.value);
    next.delete(groupId);
    albumCovers.value = next;
  }

  if (change) watch(change, (value) => {
    if (!value) return;
    if (value.url) {
      setAlbumCover({ groupId: value.groupId, status: "custom", dataUrl: value.url,
        candidates: [], failedTracks: 0, writtenTracks: 0, message: null });
    } else {
      deleteAlbumCover(value.groupId);
      scheduleVisibleCovers();
    }
  });
  return { albumCovers, setAlbumCover, deleteAlbumCover };
}
