<script setup lang="ts">
import { onMounted, ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { X } from "@lucide/vue";
import { TAURI_COMMANDS, type AlbumArtSettings, type MusicCollectionSummary } from "../generated/bindings";
import { t } from "../i18n";
import { normalizeError } from "../lib/errors";

const props = defineProps<{
  action: "view" | "change" | "search";
  title: string;
  coverUrl: string | null;
  trackId?: number;
  collectionId?: string;
}>();
const emit = defineEmits<{
  close: [];
  savedCollection: [collection: MusicCollectionSummary];
  changed: [groupId: string, url: string | null];
}>();
const dialog = ref<HTMLDialogElement>();
const preview = ref<string | null>(null);
const busy = ref(false);
const saving = ref(false);
const permissionRequired = ref(false);
const error = ref("");

onMounted(async () => {
  if (dialog.value?.showModal) dialog.value.showModal();
  else dialog.value?.setAttribute("open", "");
  if (props.action === "search") await search();
  if (props.action === "view" && props.trackId != null) {
    try {
      preview.value = await invoke<string | null>(TAURI_COMMANDS.localTrackCoverDataUrl, {
        trackId: props.trackId, original: true,
      });
    } catch (cause) {
      error.value = normalizeError(cause);
    }
  }
});

async function search(authorize = false) {
  busy.value = true;
  error.value = "";
  try {
    permissionRequired.value = !authorize
      && !(await invoke<AlbumArtSettings>(TAURI_COMMANDS.getAlbumArtSettings)).networkEnabled;
    if (permissionRequired.value) return;
    preview.value = await invoke<string | null>(TAURI_COMMANDS.previewLocalAlbumCover, { trackId: props.trackId, allowOnce: authorize });
    if (!preview.value) error.value = t("No matching cover found");
  } catch (cause) {
    error.value = normalizeError(cause);
  } finally {
    busy.value = false;
  }
}

function chooseFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  preview.value = null;
  if (!file) return;
  if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 4 * 1024 * 1024) {
    error.value = t("Choose a JPEG or PNG up to 4 MB");
    return;
  }
  error.value = "";
  busy.value = true;
  const reader = new FileReader();
  reader.onload = () => { preview.value = String(reader.result); };
  reader.onerror = () => { error.value = t("Could not read image"); };
  reader.onloadend = () => { busy.value = false; };
  reader.readAsDataURL(file);
}

async function save(dataUrl: string | null) {
  saving.value = true;
  try {
    if (props.collectionId) {
      const collection = await invoke<MusicCollectionSummary>(TAURI_COMMANDS.setMusicCollectionCover, {
        collectionId: props.collectionId, dataUrl,
      });
      emit("savedCollection", collection);
      emit("close");
      return;
    }
    const [groupId, url] = await invoke<[string, string | null]>(TAURI_COMMANDS.setLocalAlbumCover, {
      trackId: props.trackId, dataUrl,
    });
    emit("changed", groupId, url);
    emit("close");
  } catch (cause) {
    error.value = normalizeError(cause);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <dialog ref="dialog" class="modal" :aria-label="title" @cancel.prevent="!saving && emit('close')">
    <div class="modal-box flex flex-col gap-4" :class="action === 'view' ? 'w-fit max-w-[95vw]! p-2' : 'max-w-sm! p-5'">
      <div class="flex items-center justify-between gap-2">
        <h2 class="truncate font-semibold">{{ title }}</h2>
        <button type="button" class="btn btn-square btn-ghost btn-sm" :aria-label="t('Close')" :disabled="saving" @click="emit('close')"><X :size="17" /></button>
      </div>
      <img v-if="preview || (action === 'view' && coverUrl)" :src="preview || coverUrl!" :alt="title" class="min-h-0 self-center rounded object-contain" :class="action === 'view' ? 'max-h-[80dvh]' : 'max-h-[35dvh]'" @error="error = t('Could not read image')" />
      <template v-if="action !== 'view'">
        <p v-if="!collectionId" class="text-sm text-muted">{{ t("Changes apply to this album in Fika Music only. Audio files stay unchanged.") }}</p>
        <input v-if="action === 'change'" class="file-input file-input-sm w-full" type="file" accept="image/jpeg,image/png" :aria-label="t('Choose a JPEG or PNG up to 4 MB')" :disabled="busy || saving" @change="chooseFile" />
        <p v-if="permissionRequired" class="text-sm">{{ t("Send this album and artist to MusicBrainz and fetch artwork from Cover Art Archive for this search?") }}</p>
        <span v-if="busy" class="loading loading-spinner self-center" role="status" :aria-label="t('Loading')"></span>
      </template>
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
      <div v-if="action !== 'view'" class="flex flex-wrap justify-end gap-2">
        <button v-if="action === 'change'" class="btn btn-ghost btn-sm" :disabled="busy || saving" @click="save(null)">{{ t("Restore default cover") }}</button>
        <button v-if="permissionRequired" class="btn btn-primary btn-sm" :disabled="busy" @click="search(true)">{{ t("Allow once") }}</button>
        <button v-else-if="action === 'search' && error && !preview" class="btn btn-sm" @click="search()">{{ t("Retry") }}</button>
        <button v-else class="btn btn-primary btn-sm" :disabled="busy || saving || !preview" @click="save(preview)">{{ t("Use this cover") }}</button>
      </div>
    </div>
    <button class="modal-backdrop" :disabled="saving" :aria-label="t('Close')" @click="emit('close')"></button>
  </dialog>
</template>
