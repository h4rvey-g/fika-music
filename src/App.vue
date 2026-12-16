<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { provideCoverChanges } from "./composables/use-album-covers";
import PanelResizeHandle from "./components/PanelResizeHandle.vue";
import { useWorkspaceLayout, type CollectionViewState } from "./composables/use-workspace-layout";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  AlertCircle,
  AudioLines,
  Captions,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Ellipsis,
  FolderOpen,
  FolderPlus,
  Gauge,
  Headphones,
  History,
  ImagePlus,
  Search,
  Heart,
  Keyboard,
  Library,
  Languages,
  ListMusic,
  ListPlus,
  ListOrdered,
  Menu,
  Music2,
  Pause,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Play,
  Plus,
  Plug,
  Radio,
  RefreshCw,
  Repeat2,
  RotateCcw,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "@lucide/vue";
import LibraryBrowser from "./components/LibraryBrowser.vue";
import CollectionBrowser from "./components/CollectionBrowser.vue";
import AudioSourceManager from "./components/AudioSourceManager.vue";
import KugouSource from "./components/KugouSource.vue";
import PluginManager from "./components/PluginManager.vue";
import PluginWorkspace from "./components/PluginWorkspace.vue";
import NeteaseSource from "./components/NeteaseSource.vue";
import CoverDialog from "./components/CoverDialog.vue";
import PlaybackTimeline from "./components/PlaybackTimeline.vue";
import NowPlayingPanel from "./components/NowPlayingPanel.vue";
import PlaybackQueue from "./components/PlaybackQueue.vue";
import PlaybackQueueArtwork from "./components/PlaybackQueueArtwork.vue";
import NowPlayingLyricsSettings from "./components/NowPlayingLyricsSettings.vue";
import DesktopLyricsSettings from "./components/DesktopLyricsSettings.vue";
import AppUpdateSettings from "./components/AppUpdateSettings.vue";
import SystemShortcutSettings from "./components/SystemShortcutSettings.vue";
import OnlineMusic from "./components/OnlineMusic.vue";
import OnlineMusicSettingsPanel from "./components/OnlineMusicSettings.vue";
import fikaLogoUrl from "../src-tauri/icons/fika.svg";
import { useLibraryScan } from "./composables/use-library-scan";
import { useAppUpdater } from "./composables/use-app-updater";
import { useGlobalShortcuts } from "./composables/use-global-shortcuts";
import { useOnlineMusicConfig } from "./composables/use-online-music-config";
import { NETEASE_PLUGIN_ID } from "./lib/netease-api";
import { KUGOU_PLUGIN_ID } from "./lib/kugou-api";
import {
  buildAudioSourceOptions,
  listAudioSources,
  type AudioSourceRecord,
} from "./lib/audio-source-api";
import { listPlugins, type PluginRecord } from "./lib/plugin-api";
import { ZH_CN_MESSAGES } from "./i18n/zh-CN";
import { PlayCountTracker } from "./lib/play-count-tracker";
import { normalizeError } from "./lib/errors";
import { ExpiringCache } from "./lib/expiring-cache";
import {
  LOCALE_OPTIONS,
  currentLocale,
  setLocale,
  t,
  type SupportedLocale,
} from "./i18n";
import {
  cacheOnlinePlayback,
  clearPreloadedMedia,
  clearOnlinePlaybackFailures,
  removeCachedOnlinePlayback,
  invalidateOnlinePlaybackCaches,
  preloadMediaUrl,
  playbackAttemptKey,
  reportOnlinePlaybackFailure,
  resolveOnlineTrack,
  updateOnlineMusicSettings,
  OnlinePlaybackResolutionError,
  type OnlinePlayback,
  type OnlineTrack,
} from "./lib/online-music-api";
import {
  playbackTrackInputFromCollectionItem,
  playbackQueueItemTitle,
  playbackQueueItemSubtitle,
  type PlaybackQueueItem,
} from "./lib/playback-queue";
import {
  PLAYBACK_QUEUE_PAGE_SIZE,
  appendPlaybackSessionStream,
  clearPlaybackSessionUpcoming,
  closePlaybackSessionStream,
  failPlaybackSessionCurrent,
  getPlaybackSession,
  localPlaybackInput,
  markPlaybackSessionStarted,
  movePlaybackSessionItem,
  nextPlaybackSessionItem,
  onlinePlaybackInput,
  playNextInPlaybackSession,
  previousPlaybackSessionItem,
  removePlaybackSessionItem,
  replaceLocalPlaybackSession,
  replacePlaybackSession,
  savePlaybackSessionProgress,
  selectPlaybackSessionItem,
  setPlaybackSessionMode,
  setPlaybackSessionPaused,
} from "./lib/playback-session-api";
import { TAURI_COMMANDS } from "./generated/bindings";
import type {
  AudioSourceSelectionMode,
  LibraryChangedEvent,
  LibraryPlaybackQueue,
  LocalTrack,
  LocalTrackPlaybackDetails,
  MediaSource,
  OnlineMusicSettings,
  PlaybackSessionSnapshot,
  PlaybackTrackInput,
  ResolvedLyrics,
  SourceQuality,
  TrackLyricsQuery,
} from "./generated/bindings";
import {
  DEFAULT_UI_PREFERENCES,
  THEME_GROUPS,
  THEME_MODE_OPTIONS,
  loadUiPreferences,
  saveUiPreferences,
  type PlaybackMode,
  type ThemePreference,
} from "./lib/ui-preferences";
import {
  APP_SHORTCUTS,
  SHORTCUT_CATEGORIES,
  isInteractiveShortcutTarget,
  matchKeyboardShortcut,
  shortcutAriaKeys,
  shortcutDisplayBindings,
  shortcutHint,
  type AppShortcutId,
} from "./lib/keyboard-shortcuts";
import {
  GLOBAL_SHORTCUT_ACTIONS,
  captureGlobalShortcut,
  globalShortcutAriaKeys,
  type GlobalShortcutAction,
  type GlobalShortcutCaptureError,
} from "./lib/global-shortcut-preferences";
import {
  applyCoverTheme,
  clearCoverTheme,
  extractCoverTheme,
} from "./lib/dynamic-theme";
import {
  DEFAULT_DESKTOP_LYRICS_PREFERENCES,
  DESKTOP_LYRICS_HIDE_EVENT,
  DESKTOP_LYRICS_READY_EVENT,
  DESKTOP_LYRICS_UPDATE_EVENT,
  desktopLyricsMessage,
  loadDesktopLyricsPreferences,
  parseDesktopLyricsPreferences,
  resolveDesktopLyricLines,
  saveDesktopLyricsPreferences,
  type DesktopLyricsPreferences,
  type DesktopLyricsState,
} from "./lib/desktop-lyrics";
import {
  broadcastDesktopLyricsState,
  syncDesktopLyricsWindow,
  syncMenuBarLyrics,
} from "./lib/desktop-lyrics-window";
import {
  DEFAULT_NOW_PLAYING_LYRICS_PREFERENCES,
  NOW_PLAYING_LYRICS_SETTINGS_ID,
  loadNowPlayingLyricsPreferences,
  parseNowPlayingLyricsPreferences,
  saveNowPlayingLyricsPreferences,
  type NowPlayingLyricsPreferences,
} from "./lib/now-playing-lyrics";
import {
  COLLECTION_DRAG_TYPE,
  addMusicCollectionItemsToMusicCollection,
  addLocalSelectionToMusicCollection,
  createMusicCollection,
  deleteMusicCollection,
  listMusicCollections,
  readCollectionDragPayload,
  renameMusicCollection,
  type CollectionSeed,
  type CollectionItemSelection,
  type LocalCollectionSelection,
  type MusicCollectionItem,
  type MusicCollectionMutation,
  type MusicCollectionSummary,
  type SmartCollectionRule,
} from "./lib/collection-api";
import {
  SMART_COLLECTION_FIELD_OPTIONS,
  SMART_COLLECTION_OPERATOR_LABELS,
  createDefaultSmartCollectionRule,
  isNumericSmartCollectionField,
  resetSmartCollectionRuleOperator,
  smartCollectionOperators,
  smartCollectionRulesAreComplete,
} from "./lib/smart-collection-model";
import { viewportMenuPosition } from "./lib/viewport-layout";

type LibraryBrowserInstance = {
  refresh: () => Promise<void>;
  rememberScroll: () => void;
  startFirstTrack: () => Promise<void>;
  startRandomTrack: () => Promise<void>;
  updatePlayCount: (trackId: number, playCount: number) => void;
};

type CollectionBrowserInstance = {
  refresh: () => Promise<void>;
  rememberScroll: () => void;
  startCollection: (collectionId?: string) => Promise<void>;
  startFirstTrack: (collectionId?: string) => Promise<void>;
  updatePlayCount: (trackId: number, playCount: number) => void;
};

type OnlineMusicInstance = {
  addToFavorites: (track: OnlineTrack) => Promise<void>;
  downloadTrack: (track: OnlineTrack) => Promise<void>;
  focusSearch: () => void;
  isDownloadActionPending: () => boolean;
  isTrackActionPending: (track: OnlineTrack, action: "favorite" | "playlist") => boolean;
  isTrackFavorite: (track: OnlineTrack) => boolean;
  openPlaylistPicker: (track: OnlineTrack) => Promise<void>;
  showHome: () => void;
  updateSettings: (settings: OnlineMusicSettings) => void;
};

type OnlineQueueLoadMore = () => Promise<OnlineTrack[]>;

type PreloadedOnlinePlayback = {
  entryId: string;
  playback: OnlinePlayback;
  preparedAt: number;
};

type TrackNavigationMediaAction = "previoustrack" | "nexttrack";

type MediaSessionWithTrackNavigation = {
  setActionHandler: (
    action: TrackNavigationMediaAction,
    handler: (() => void) | null,
  ) => void;
};

const mainSections = [
  {
    id: "local",
    label: "Local Music",
    icon: Library,
  },
  {
    id: "online",
    label: "Online Music",
    icon: Radio,
  },
  { id: "recent", label: "Recently played", icon: History },
] as const;

const downloadsSection = { id: "downloads", label: "Downloads" } as const;
const managementSections = [
  {
    id: "sources",
    label: "Audio Sources",
    icon: AudioLines,
  },
  {
    id: "plugins",
    label: "Plugins",
    icon: Plug,
  },
] as const;

const settingsSection = {
  id: "settings",
  label: "Settings",
  icon: Settings,
} as const;

const settingsTabs = [
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "playback", label: "Playback", icon: Headphones },
  { id: "shortcuts", label: "Keyboard shortcuts", icon: Keyboard },
  { id: "library", label: "Library", icon: FolderOpen },
  { id: "online", label: "Online Music", icon: Radio },
  { id: "lyrics", label: "Lyrics", icon: Captions },
  { id: "updates", label: "Software update", icon: RefreshCw },
] as const;
const SETTINGS_PANEL_ID = "settings-panel";
const settingsIndex: Record<SettingsTab, Record<string, string>> = {
  appearance: { "theme-preference": "Theme", "language-preference": "Language" },
  playback: { "default-volume": "Volume" },
  shortcuts: {
    "system-shortcuts": "System shortcuts",
    ...Object.fromEntries(APP_SHORTCUTS.map(({ id, label }) => [`shortcut-${id}`, label])),
  },
  library: { "music-folder": "Music folder" },
  online: {
    "channel-priority": "Search channels and priority",
    "source-selection": "Audio Source selection",
    "playback-quality": "Playback quality",
    "playback-cache": "Playback cache limit (MB)",
    "source-timeout": "Per-source budget",
    "playback-timeout": "Playback timeout",
    "search-history": "Recent search history",
    "download-directory": "Download directory",
    "filename-template": "Filename template",
    "favorite-downloads": "Add downloads to My Favorite Music",
    "download-quality": "Download quality",
    "concurrent-songs": "Concurrent songs",
    "batch-notifications": "Batch completion notifications",
  },
  lyrics: {
    [NOW_PLAYING_LYRICS_SETTINGS_ID]: "Now playing lyrics",
    "lyrics-font": "Typeface",
    "lyrics-weight": "Current line weight",
    "lyrics-size": "Size",
    "lyrics-spacing": "Line spacing",
    "lyrics-align": "Alignment",
    "lyrics-opacity": "Other line opacity",
    "playing-activeColor": "Current lyric color",
    "playing-inactiveColor": "Other lyrics color",
    "desktop-overlay": "Desktop overlay",
    "desktop-font": "Desktop lyrics typeface",
    "desktop-weight": "Desktop lyrics weight",
    "desktop-size": "Desktop lyrics size",
    "desktop-align": "Desktop lyrics alignment",
    "desktop-activeColor": "Desktop lyrics current line color",
    "desktop-inactiveColor": "Next lyric color",
    "desktop-backgroundColor": "Desktop lyrics background color",
    "menu-lyrics": "Menu bar lyrics",
    "lyrics-top": "Always on top",
    "lyrics-lock": "Lock window",
    "lyrics-next": "Next line",
    "lyrics-background": "Background opacity",
    "lyrics-effect": "Text effect",
  },
  updates: { "update-settings": "Check for updates" },
};
const settingsQuery = ref("");
const settingsPanel = ref<HTMLElement>();
const settingsResults = computed(() => {
  const keyword = settingsQuery.value.trim().toLowerCase();
  if (!keyword) return [];
  return settingsTabs.flatMap((tab) => Object.entries(settingsIndex[tab.id])
    .filter(([, label]) => {
      const text = [label, tab.label, ZH_CN_MESSAGES[label], ZH_CN_MESSAGES[tab.label]].join(" ").toLowerCase();
      return keyword.split(/\s+/).every((term) => text.includes(term));
    })
    .map(([target, label]) => ({ tab, label, target })));
});
let pendingSetting = "";

function focusSetting() {
  if (!pendingSetting) return;
  const target = settingsPanel.value?.querySelector<HTMLElement>(`[id="${pendingSetting}"]`);
  if (!target) return;
  pendingSetting = "";
  target.focus({ preventScroll: true });
  target.scrollIntoView?.({ block: "center" });
}

function openSetting(result: typeof settingsResults.value[number]) {
  selectSettingsTab(result.tab.id);
  pendingSetting = result.target;
  void nextTick(focusSetting);
}

const shortcutGroups = SHORTCUT_CATEGORIES.map((category) => ({
  category,
  shortcuts: APP_SHORTCUTS.filter((shortcut) => shortcut.category === category),
}));

const STREAM_QUALITY_OPTIONS: ReadonlyArray<{ value: SourceQuality; label: string }> = [
  { value: "128k", label: "128 kbps" },
  { value: "320k", label: "320 kbps" },
  { value: "flac", label: "FLAC" },
  { value: "flac24bit", label: "FLAC 24-bit" },
];

const sections = [...mainSections, downloadsSection, ...managementSections, settingsSection];
type AppSection = (typeof sections)[number]["id"];
type ActiveSection = AppSection | "plugin" | "collection";
type SettingsTab = (typeof settingsTabs)[number]["id"];
type AppLocation =
  | { section: AppSection; pluginId: null; collectionId: null }
  | { section: "plugin"; pluginId: string; collectionId: null }
  | { section: "collection"; pluginId: null; collectionId: string };

type PositionedMenu = { x: number; y: number };
type CollectionNameDialog =
  | { intent: "create"; seed: CollectionSeed }
  | { intent: "rename"; collectionId: string };

const MOUSE_BACK_BUTTON = 3;
const MOUSE_FORWARD_BUTTON = 4;
const savedUiPreferences = loadUiPreferences();
setLocale(savedUiPreferences.locale);
const savedDesktopLyricsPreferences = loadDesktopLyricsPreferences();
const savedNowPlayingLyricsPreferences = loadNowPlayingLyricsPreferences();
const appError = ref<string | null>(null);

function playbackErrorMessage(error: unknown) {
  if (!(error instanceof OnlinePlaybackResolutionError) || !error.failures.length) {
    return normalizeError(error);
  }
  const attempts = error.failures.map(
    (failure) => `• ${failure.audioSourceName}: ${failure.reason}`,
  );
  return [t("Online playback failed. Tried music sources:"), ...attempts].join("\n");
}
const libraryScan = useLibraryScan((message) => {
  appError.value = message;
});
const appUpdater = useAppUpdater();
const globalShortcuts = useGlobalShortcuts((action) => {
  runAppShortcut(action);
});
const globalShortcutBindings = globalShortcuts.bindings;
const globalShortcutErrors = globalShortcuts.errors;
const applyingGlobalShortcut = globalShortcuts.applyingAction;
const {
  scanStatus,
  selectedFolder,
  scanMessage,
  isChoosingFolder,
  chooseFolder,
} = libraryScan;
const activeSection = ref<ActiveSection>("local");
const activeSettingsTab = ref<SettingsTab>("appearance");
const activePluginId = ref<string | null>(null);
const activeCollectionId = ref<string | null>(null);
const pluginRecords = ref<PluginRecord[]>([]);
const audioSourceRecords = ref<AudioSourceRecord[]>([]);
const musicCollections = ref<MusicCollectionSummary[]>([]);
const collectionsExpanded = ref(true);
const draggedCollection = ref<string | null>(null);
const draggedCollectionIndex = computed(() => musicCollections.value.findIndex((item) => item.id === draggedCollection.value));
const collectionCover = ref<MusicCollectionSummary | null>(null);
const undoCollectionId = ref<string | null>(null);
const recentItems = ref<PlaybackQueueItem[]>([]);
const recentPlaybackId = ref<string>();
const collectionOrderKey = "fika.collection-order";

function orderedCollections(collections: MusicCollectionSummary[]) {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(collectionOrderKey) ?? "[]");
    if (!Array.isArray(ids)) return collections;
    const order = new Map(ids.map((id, index) => [id, index]));
    return [...collections].sort((a, b) => (order.get(a.id) ?? ids.length) - (order.get(b.id) ?? ids.length));
  } catch {
    return collections;
  }
}

function moveCollection(id: string, targetIndex: number) {
  const list = [...musicCollections.value];
  const index = list.findIndex((item) => item.id === id);
  if (index < 0 || index === targetIndex || !list[targetIndex]) return;
  const [moved] = list.splice(index, 1);
  list.splice(targetIndex, 0, moved);
  musicCollections.value = list;
  try {
    localStorage.setItem(collectionOrderKey, JSON.stringify(list.map((item) => item.id)));
  } catch {
    showCollectionNotice(t("Could not save collection order"));
  }
}

function startCollectionDrag(event: DragEvent, id: string) {
  if (!event.dataTransfer) return;
  draggedCollection.value = id;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("application/x-fika-collection", id);
}

function endCollectionDrag() {
  draggedCollection.value = null;
  collectionDropTargetId.value = null;
}
const collectionRefreshKey = ref(0);
const collectionDropTargetId = ref<string | null>(null);
const localMusicContextMenu = ref<PositionedMenu | null>(null);
const collectionContextMenu = ref<(PositionedMenu & { collectionId: string }) | null>(null);
const collectionPickerSeed = ref<CollectionSeed | null>(null);
const selectedCollectionId = ref("");
const collectionNameDialog = ref<CollectionNameDialog | null>(null);
const collectionName = ref("");
const collectionNameInput = ref<HTMLInputElement | null>(null);
const collectionMode = ref<"manual" | "smart">("manual");
const smartCollectionRules = ref<SmartCollectionRule[]>([
  createDefaultSmartCollectionRule(),
]);
const collectionActionError = ref<string | null>(null);
const collectionActionBusy = ref(false);
const collectionDeleteTarget = ref<MusicCollectionSummary | null>(null);
const collectionNotice = ref<string | null>(null);
const creatingSmartCollection = computed(() =>
  collectionNameDialog.value?.intent === "create"
  && collectionNameDialog.value.seed.kind === "empty"
  && collectionMode.value === "smart",
);
const canSubmitCollectionName = computed(() =>
  collectionName.value.trim().length > 0
  && (!creatingSmartCollection.value
    || smartCollectionRulesAreComplete(smartCollectionRules.value)),
);
const sidebarOpen = ref(false);
const layout = useWorkspaceLayout();
const collectionViews = new Map<string, CollectionViewState>();
const managerActions = ref<HTMLElement | null>(null);
const hasDetailsPanel = computed(() => ["local", "collection", "online"].includes(activeSection.value)
  || (activeSection.value === "plugin" && activePlugin.value
    && ![NETEASE_PLUGIN_ID, KUGOU_PLUGIN_ID].includes(activePlugin.value.id)));
const recordingGlobalShortcut = ref<GlobalShortcutAction | null>(null);
const globalShortcutCaptureError = ref<Readonly<{
  action: GlobalShortcutAction;
  error: Exclude<GlobalShortcutCaptureError, "modifier-only">;
}> | null>(null);
const activeTrack = ref<LocalTrack | null>(null);
const activeRemoteTitle = ref<string | null>(null);
const activeOnlineTrack = ref<OnlineTrack | null>(null);
const activeRemoteQuality = ref<string | null>(null);
const activeOnlineAudioSourceId = ref<string | null>(null);
const activeOnlineChannelId = ref<string | null>(null);
const activeOnlineAttemptKey = ref<string | null>(null);
let activeOnlineCacheId: string | undefined;
const sourceChangeMessage = ref<string | null>(null);
const audioUrl = ref<string | null>(null);
const isPlaying = ref(false);
const isPlaybackWaiting = ref(false);
const playbackPosition = ref(0);
const playbackDuration = ref(0);
const volume = ref(savedUiPreferences.volume);
const playbackMode = ref<PlaybackMode>(savedUiPreferences.playbackMode);
const desktopLyricsPreferences = ref(savedDesktopLyricsPreferences);
const nowPlayingLyricsPreferences = ref(savedNowPlayingLyricsPreferences);
const themePreference = ref(savedUiPreferences.theme);
const languagePreference = computed<SupportedLocale>({
  get: () => currentLocale.value,
  set: (locale) => setLocale(locale),
});
const nowPlayingCoverUrl = ref<string | null>(null);
const dynamicThemeStatus = ref<"idle" | "waiting" | "loading" | "active" | "unavailable">("idle");
const activeLyrics = ref<ResolvedLyrics | null>(null);
const activeRemoteLyricsQuery = ref<TrackLyricsQuery | null>(null);
const isLoadingLyrics = ref(false);
const lyricsError = ref<string | null>(null);
const isPreparingPlayback = ref(false);
const playbackSession = ref<PlaybackSessionSnapshot | null>(null);
const playbackSessionLoading = ref(false);
const playbackQueueOpen = ref(false);
const activePlaybackEntryId = ref<string | null>(null);
const audioElement = ref<HTMLAudioElement | null>(null);
const playbackOptionsMenu = ref<HTMLDetailsElement | null>(null);
const libraryBrowser = ref<LibraryBrowserInstance | null>(null);
const collectionBrowser = ref<CollectionBrowserInstance | null>(null);
const onlineMusic = ref<OnlineMusicInstance | null>(null);
const libraryTrackCount = ref(0);
const remoteQueueLoadMore = ref<OnlineQueueLoadMore | null>(null);
const resolvingOnlineTrackKey = ref<string | null>(null);
const playbackAudioSourceId = ref(savedUiPreferences.audioSourceId);
const playbackQuality = ref<SourceQuality>("320k");
const audioSourceSelectionMode = ref<AudioSourceSelectionMode>("automatic");
const onlineMusicConfig = useOnlineMusicConfig();

const navigationHistory: AppLocation[] = [
  { section: "local", pluginId: null, collectionId: null },
];
let navigationHistoryIndex = 0;
let playbackDetailsGeneration = 0;
let playbackRequestGeneration = 0;
let failingPlaybackEntryId: string | null = null;
let onlinePlaybackController: AbortController | null = null;
let onlinePreloadController: AbortController | null = null;
let onlinePreloadTimer: ReturnType<typeof setTimeout> | null = null;
let preloadedOnlinePlayback: PreloadedOnlinePlayback | null = null;
let pendingRemoteQueueLoad: Promise<OnlineTrack[]> | null = null;
let remoteQueueGeneration = 0;
let audioSourceSelectionModeGeneration = 0;
let sourceChangeMessageTimer: ReturnType<typeof setTimeout> | null = null;
let collectionNoticeTimer: ReturnType<typeof setTimeout> | null = null;
let sidebarPlaybackGeneration = 0;
let dynamicThemeGeneration = 0;
let volumeBeforeMute = savedUiPreferences.volume > 0 ? savedUiPreferences.volume : 0.8;
let lastPersistedPlaybackSecond = -1;
const desktopLyricsUnlisteners: UnlistenFn[] = [];
const collectionUnlisteners: UnlistenFn[] = [];
const failedOnlineAttempts = new ExpiringCache<string, true>(5 * 60_000, 256);
const failedOnlineUrls = new ExpiringCache<string, true>(5 * 60_000, 256);
const playCountTracker = new PlayCountTracker();

const enabledPlugins = computed(() => pluginRecords.value.filter((plugin) => plugin.enabled));
const availableAudioSources = computed(() => buildAudioSourceOptions(audioSourceRecords.value));
const activePlugin = computed(
  () => enabledPlugins.value.find((plugin) => plugin.id === activePluginId.value) ?? null,
);
const activeCollection = computed(
  () => musicCollections.value.find((collection) => collection.id === activeCollectionId.value) ?? null,
);
const currentSectionLabel = computed(() => {
  if (activeSection.value === "collection" && activeCollection.value) {
    return activeCollection.value.name;
  }
  if (activeSection.value === "plugin" && activePlugin.value) {
    return activePlugin.value.name;
  }

  const section = sections.find((candidate) => candidate.id === activeSection.value)
    ?? mainSections[0];
  return t(section.label);
});
const nowPlayingTitle = computed(() =>
  activeTrack.value?.title || activeRemoteTitle.value || t("Nothing playing"),
);
const nowPlayingSubtitle = computed(() => {
  if (activeTrack.value) {
    return trackSubtitle(activeTrack.value);
  }

  if (!activeRemoteTitle.value) return t("Select a local or remote track");
  return activeOnlineTrack.value
    ? [activeOnlineTrack.value.artist, activeOnlineTrack.value.album].filter(Boolean).join(" - ")
    : t("Remote track");
});
const immersive = ref(false);
const exitPlayer = ref<HTMLButtonElement>();
const trackInfo = ref<HTMLButtonElement>();
const coverAction = ref<"view" | "change" | "search" | null>(null);
const coverChange = provideCoverChanges();
const hasTrack = computed(() => Boolean(activeTrack.value || activeRemoteTitle.value));
const panelProps = computed(() => ({
  title: nowPlayingTitle.value,
  subtitle: nowPlayingSubtitle.value,
  coverUrl: nowPlayingCoverUrl.value,
  lyrics: activeLyrics.value,
  lyricsLoading: isLoadingLyrics.value,
  lyricsError: lyricsError.value,
  playbackPosition: playbackPosition.value,
  lyricsPreferences: nowPlayingLyricsPreferences.value,
  canRetry: Boolean(activeTrack.value || activeRemoteLyricsQuery.value),
  hasTrack: hasTrack.value,
  canChangeCover: Boolean(activeTrack.value?.album?.trim()),
  onRetryLyrics: retryLyrics,
  onSeekPlayback: seekPlaybackTo,
  onOpenLyricsSettings: openNowPlayingLyricsSettings,
  onExpand: () => setImmersive(true),
  onCoverAction: (action: typeof coverAction.value) => { coverAction.value = action; },
}));

async function setImmersive(open: boolean) {
  if (open === immersive.value) return;
  immersive.value = open;
  await nextTick();
  if (open === immersive.value) (open ? exitPlayer : trackInfo).value?.focus({ preventScroll: true });
}

watch(activePlaybackEntryId, () => { coverAction.value = null; });

async function updateCover(groupId: string, url: string | null) {
  coverChange.value = { groupId, url };
  const id = activeTrack.value?.id;
  if (id == null) return;
  try {
    const cover = url ?? await invoke<string | null>(TAURI_COMMANDS.localTrackCoverDataUrl, { trackId: id });
    if (activeTrack.value?.id === id) nowPlayingCoverUrl.value = cover;
  } catch (error) {
    appError.value = normalizeError(error);
  }
}

const activeOnlineTrackSupportsLibraryActions = computed(() => {
  const track = activeOnlineTrack.value;
  return Boolean(track?.candidates.some((candidate) =>
    candidate.pluginId === NETEASE_PLUGIN_ID || candidate.pluginId === KUGOU_PLUGIN_ID
  ));
});
const activeOnlineTrackIsFavorite = computed(() => {
  const track = activeOnlineTrack.value;
  return Boolean(track && onlineMusic.value?.isTrackFavorite(track));
});
const activeOnlineFavoritePending = computed(() => {
  const track = activeOnlineTrack.value;
  return Boolean(track && onlineMusic.value?.isTrackActionPending(track, "favorite"));
});
const activeOnlinePlaylistPending = computed(() => {
  const track = activeOnlineTrack.value;
  return Boolean(track && onlineMusic.value?.isTrackActionPending(track, "playlist"));
});
const activeOnlineDownloadPending = computed(() => onlineMusic.value?.isDownloadActionPending() ?? false);
const volumePercent = computed(() => Math.round(volume.value * 100));
const canTogglePlayback = computed(() =>
  !isPreparingPlayback.value
  && Boolean(
    activeTrack.value
    || activeRemoteTitle.value
    || playbackSession.value?.current
    || playbackSession.value?.canGoNext
    || libraryTrackCount.value,
  ),
);
const currentPlaybackAudioSourceId = computed(() =>
  activeOnlineTrack.value
    ? activeOnlineAudioSourceId.value
    : playbackAudioSourceId.value,
);
const automaticAudioSourceSelection = computed(
  () => audioSourceSelectionMode.value === "automatic",
);
const currentPlaybackQuality = computed(() =>
  activeOnlineTrack.value && activeRemoteQuality.value
    ? activeRemoteQuality.value
    : playbackQuality.value,
);
const displayedPlaybackQueue = computed(() => playbackSession.value?.upcoming ?? []);
const playbackQueueCurrent = computed(() => playbackSession.value?.current ?? null);
const playbackQueueTotal = computed(() => playbackSession.value?.upcomingTotal ?? 0);
const canLoadMorePlaybackQueue = computed(() =>
  displayedPlaybackQueue.value.length < playbackQueueTotal.value,
);
const canGoPrevious = computed(() => playbackSession.value?.canGoPrevious ?? false);
const canGoNext = computed(() => playbackSession.value?.canGoNext ?? false);
const playbackModeLabel = computed(() => {
  switch (playbackMode.value) {
    case "shuffle":
      return t("Shuffle");
    case "repeat":
      return t("Repeat all");
    default:
      return t("Sequential");
  }
});
const nextPlaybackModeLabel = computed(() => {
  switch (playbackMode.value) {
    case "sequential":
      return t("Shuffle");
    case "shuffle":
      return t("Repeat all");
    default:
      return t("Sequential");
  }
});
const desktopLyricLines = computed(() => {
  if (!activeTrack.value && !activeRemoteTitle.value) {
    return desktopLyricsMessage(t("Nothing playing"));
  }
  if (isLoadingLyrics.value) {
    return desktopLyricsMessage(t("Loading lyrics"));
  }
  if (lyricsError.value) {
    return desktopLyricsMessage(t("Lyrics unavailable"));
  }
  return resolveDesktopLyricLines(
    activeLyrics.value,
    playbackPosition.value,
    playbackDuration.value,
  );
});
const desktopLyricsState = computed<DesktopLyricsState>(() => ({
  title: nowPlayingTitle.value,
  subtitle: nowPlayingSubtitle.value,
  ...desktopLyricLines.value,
  isPlaying: isPlaying.value,
  clockRunning: isPlaying.value && !isPlaybackWaiting.value,
  playbackRate: audioElement.value?.playbackRate || 1,
  playbackPositionMs: playbackPosition.value * 1_000,
  preferences: { ...desktopLyricsPreferences.value },
}));

watch(
  [themePreference, nowPlayingCoverUrl],
  ([theme, coverUrl]) => void applyTheme(theme, coverUrl),
  { immediate: true },
);
watch(volume, (nextVolume) => {
  if (nextVolume > 0) volumeBeforeMute = nextVolume;
  updateVolume();
});
watch(audioUrl, () => {
  playbackPosition.value = 0;
  playbackDuration.value = 0;
});
watch(playbackMode, (mode) => {
  cancelOnlinePreload();
  if (mode) scheduleNextOnlinePreload();
});
watch([playbackQuality, playbackAudioSourceId], cancelOnlinePreload);
watch(
  [
    themePreference,
    languagePreference,
    playbackAudioSourceId,
    volume,
    playbackMode,
  ],
  () => {
    saveUiPreferences({
      locale: languagePreference.value,
      theme: themePreference.value,
      audioSourceId: playbackAudioSourceId.value,
      volume: volume.value,
      playbackMode: playbackMode.value,
    });
  },
);
watch(
  desktopLyricsPreferences,
  (preferences) => {
    saveDesktopLyricsPreferences(preferences);
    void syncDesktopLyricsWindow(desktopLyricsState.value);
    void syncMenuBarLyrics(desktopLyricsState.value);
  },
  { deep: true },
);
watch(
  nowPlayingLyricsPreferences,
  (preferences) => saveNowPlayingLyricsPreferences(preferences),
  { deep: true },
);
watch(
  [
    nowPlayingTitle,
    nowPlayingSubtitle,
    desktopLyricLines,
    playbackPosition,
    isPlaying,
    isPlaybackWaiting,
  ],
  () => void broadcastDesktopLyricsState(desktopLyricsState.value),
);
watch(
  [
    nowPlayingTitle,
    nowPlayingSubtitle,
    () => desktopLyricLines.value.currentLine,
    () => desktopLyricLines.value.currentLineKey,
  ],
  () => void syncMenuBarLyrics(desktopLyricsState.value),
);

onMounted(async () => {
  document.addEventListener("click", handlePlaybackOptionsOutsideClick);
  window.addEventListener("mousedown", suppressMouseNavigationDefault);
  window.addEventListener("mouseup", handleMouseNavigation);
  window.addEventListener("auxclick", suppressMouseNavigationDefault);
  window.addEventListener("keydown", handleAppShortcut);
  setupMediaSessionActions();
  void globalShortcuts.initialize();
  void appUpdater.initialize();
  await setupDesktopLyricsEvents();
  await setupCollectionEvents();
  await Promise.all([
    libraryScan.initialize(),
    loadPluginNavigation(),
    loadAudioSourceNavigation(),
    loadCollectionNavigation(),
  ]);
  await initializePlaybackSession();
  const modeGeneration = audioSourceSelectionModeGeneration;
  void onlineMusicConfig.load().then(({ settings }) => {
    if (modeGeneration === audioSourceSelectionModeGeneration) {
      audioSourceSelectionMode.value = settings.audioSourceSelectionMode;
      playbackQuality.value = settings.playbackQuality;
    }
  }).catch(() => undefined);
  await syncDesktopLyricsWindow(desktopLyricsState.value);
  await syncMenuBarLyrics(desktopLyricsState.value);
});

onBeforeUnmount(() => {
  dynamicThemeGeneration += 1;
  clearCoverTheme(document.documentElement);
  document.removeEventListener("click", handlePlaybackOptionsOutsideClick);
  window.removeEventListener("mousedown", suppressMouseNavigationDefault);
  window.removeEventListener("mouseup", handleMouseNavigation);
  window.removeEventListener("auxclick", suppressMouseNavigationDefault);
  window.removeEventListener("keydown", handleAppShortcut);
  clearMediaSessionActions();
  libraryScan.dispose();
  if (sourceChangeMessageTimer) clearTimeout(sourceChangeMessageTimer);
  if (collectionNoticeTimer) clearTimeout(collectionNoticeTimer);
  playbackDetailsGeneration += 1;
  playbackRequestGeneration += 1;
  onlinePlaybackController?.abort();
  clearRemoteQueueContinuation();
  for (const unlisten of desktopLyricsUnlisteners) unlisten();
  for (const unlisten of collectionUnlisteners) unlisten();
  void globalShortcuts.dispose();
  appUpdater.dispose();
  sampleListeningTime();
  persistPlaybackProgress();
});

function setMediaSessionAction(
  action: TrackNavigationMediaAction,
  handler: (() => void) | null,
) {
  const mediaSession = (
    navigator as Navigator & { mediaSession?: MediaSessionWithTrackNavigation }
  ).mediaSession;
  if (!mediaSession) return;

  try {
    mediaSession.setActionHandler(action, handler);
  } catch {
    // WebKit can expose MediaSession while rejecting an unsupported action.
  }
}

function setupMediaSessionActions() {
  setMediaSessionAction("previoustrack", () => void playPreviousTrack());
  setMediaSessionAction("nexttrack", () => void playNextTrack());
}

function clearMediaSessionActions() {
  setMediaSessionAction("previoustrack", null);
  setMediaSessionAction("nexttrack", null);
}

function handleAppShortcut(event: KeyboardEvent) {
  if (recordingGlobalShortcut.value) {
    handleGlobalShortcutRecording(event);
    return;
  }
  if (event.defaultPrevented || event.isComposing) return;
  if (event.key === "Escape" && immersive.value && !document.querySelector("dialog[open]")) {
    if (playbackOptionsMenu.value?.open) closePlaybackOptionsMenu();
    else void setImmersive(false);
    event.preventDefault();
    return;
  }
  const match = matchKeyboardShortcut(event);
  if (!match || (event.repeat && !match.shortcut.allowRepeat)) return;

  const openDialog = document.querySelector("dialog[open]");
  if (openDialog) return;

  if (!match.binding.allowInInteractive && isInteractiveShortcutTarget(event.target)) {
    return;
  }
  if (!runAppShortcut(match.shortcut.id)) return;
  event.preventDefault();
}

function startGlobalShortcutRecording(action: GlobalShortcutAction) {
  if (!globalShortcuts.available || applyingGlobalShortcut.value) return;
  if (recordingGlobalShortcut.value === action) {
    recordingGlobalShortcut.value = null;
    globalShortcutCaptureError.value = null;
    return;
  }
  recordingGlobalShortcut.value = action;
  globalShortcutCaptureError.value = null;
  globalShortcuts.clearError(action);
}

function handleGlobalShortcutRecording(event: KeyboardEvent) {
  const action = recordingGlobalShortcut.value;
  if (!action || event.isComposing) return;
  event.preventDefault();

  if (event.key === "Escape") {
    recordingGlobalShortcut.value = null;
    globalShortcutCaptureError.value = null;
    return;
  }
  if ((event.key === "Backspace" || event.key === "Delete")
    && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
    recordingGlobalShortcut.value = null;
    globalShortcutCaptureError.value = null;
    void globalShortcuts.clearBinding(action);
    return;
  }

  const captured = captureGlobalShortcut(event);
  if (captured.error === "modifier-only") return;
  if (captured.error) {
    globalShortcutCaptureError.value = { action, error: captured.error };
    return;
  }

  recordingGlobalShortcut.value = null;
  globalShortcutCaptureError.value = null;
  void globalShortcuts.setBinding(action, captured.shortcut);
}

function clearGlobalShortcut(action: GlobalShortcutAction) {
  if (recordingGlobalShortcut.value === action) {
    recordingGlobalShortcut.value = null;
    globalShortcutCaptureError.value = null;
  }
  void globalShortcuts.clearBinding(action);
}

function runAppShortcut(shortcut: AppShortcutId): boolean {
  switch (shortcut) {
    case "togglePlayback":
      if (!canTogglePlayback.value) return false;
      void togglePlayback();
      return true;
    case "previousTrack":
      if (isPreparingPlayback.value || !canGoPrevious.value) return false;
      void playPreviousTrack();
      return true;
    case "nextTrack":
      if (isPreparingPlayback.value || !canGoNext.value) return false;
      void playNextTrack();
      return true;
    case "seekBackward":
      return seekPlaybackBy(-5);
    case "seekForward":
      return seekPlaybackBy(5);
    case "volumeDown":
      adjustVolume(-0.05);
      return true;
    case "volumeUp":
      adjustVolume(0.05);
      return true;
    case "toggleMute":
      toggleMute();
      return true;
    case "focusSearch":
      void focusOnlineSearch();
      return true;
    case "openSettings":
      selectSection("settings");
      return true;
    case "showShortcuts":
      openShortcutSettings();
      return true;
  }
}

async function focusOnlineSearch() {
  navigateTo({ section: "online", pluginId: null, collectionId: null });
  await nextTick();
  onlineMusic.value?.focusSearch();
}

function openShortcutSettings() {
  selectSettingsTab("shortcuts");
  selectSection("settings");
}

function shortcutTitle(label: string, shortcut: AppShortcutId) {
  return `${label} (${shortcutHint(shortcut)})`;
}

function appCommandAriaKeys(shortcuts: AppShortcutId | readonly AppShortcutId[]) {
  const ids = Array.isArray(shortcuts) ? shortcuts : [shortcuts];
  const systemBindings = ids.flatMap((id) => {
    const action = GLOBAL_SHORTCUT_ACTIONS.find((candidate) => candidate.id === id);
    const binding = action ? globalShortcutBindings.value[action.id] : null;
    return binding ? [globalShortcutAriaKeys(binding)] : [];
  });
  return [shortcutAriaKeys(ids), ...systemBindings].join(" ");
}

async function setupDesktopLyricsEvents() {
  desktopLyricsUnlisteners.push(
    await listen(DESKTOP_LYRICS_READY_EVENT, () => {
      void broadcastDesktopLyricsState(desktopLyricsState.value);
    }),
    await listen(DESKTOP_LYRICS_HIDE_EVENT, () => {
      updateDesktopLyricsPreferences({ enabled: false });
    }),
    await listen<Partial<DesktopLyricsPreferences>>(DESKTOP_LYRICS_UPDATE_EVENT, (event) => {
      updateDesktopLyricsPreferences(event.payload);
    }),
  );
}

async function setupCollectionEvents() {
  collectionUnlisteners.push(
    await listen<LibraryChangedEvent>("library:changed", () => {
      collectionRefreshKey.value += 1;
      void loadCollectionNavigation();
    }),
  );
}

function selectSection(section: AppSection) {
  const resetOnlineHome = section === "online" && activeSection.value === "online";
  navigateTo({ section, pluginId: null, collectionId: null });
  if (resetOnlineHome) {
    void nextTick(() => onlineMusic.value?.showHome());
  }
}

function settingsTabId(tab: SettingsTab) {
  return `settings-tab-${tab}`;
}

function selectSettingsTab(tab: SettingsTab) {
  settingsQuery.value = "";
  pendingSetting = "";
  activeSettingsTab.value = tab;
}

function handleSettingsTabKeydown(event: KeyboardEvent) {
  const activeIndex = settingsTabs.findIndex((tab) => tab.id === activeSettingsTab.value);
  let nextIndex = activeIndex;

  switch (event.key) {
    case "ArrowRight":
      nextIndex = (activeIndex + 1) % settingsTabs.length;
      break;
    case "ArrowLeft":
      nextIndex = (activeIndex - 1 + settingsTabs.length) % settingsTabs.length;
      break;
    case "Home":
      nextIndex = 0;
      break;
    case "End":
      nextIndex = settingsTabs.length - 1;
      break;
    default:
      return;
  }

  event.preventDefault();
  const nextTab = settingsTabs[nextIndex];
  selectSettingsTab(nextTab.id);
  void nextTick(() => document.getElementById(settingsTabId(nextTab.id))?.focus());
}

function openAppUpdateSettings() {
  selectSettingsTab("updates");
  selectSection(settingsSection.id);
}

async function openNowPlayingLyricsSettings() {
  selectSettingsTab("lyrics");
  selectSection(settingsSection.id);
  await nextTick();
  const settings = document.getElementById(NOW_PLAYING_LYRICS_SETTINGS_ID);
  settings?.focus({ preventScroll: true });
  settings?.scrollIntoView?.({ behavior: "smooth", block: "start" });
}

function selectPlugin(pluginId: string) {
  navigateTo({ section: "plugin", pluginId, collectionId: null });
}

watch([activeSection, recentPlaybackId, collectionRefreshKey], async ([section], _, onCleanup) => {
  if (section !== "recent") {
    recentItems.value = [];
    return;
  }
  let cancelled = false;
  onCleanup(() => { cancelled = true; });
  try {
    const result = await invoke<PlaybackQueueItem[]>(TAURI_COMMANDS.recentlyPlayed);
    if (!cancelled) recentItems.value = result ?? [];
  } catch (error) {
    if (!cancelled) appError.value = normalizeError(error);
  }
});

async function playRecent(index: number) {
  const inputs = recentItems.value.map((item) => item.kind === "local"
    ? localPlaybackInput(item.track)
    : onlinePlaybackInput(item.track));
  const snapshot = await applyPlaybackSessionMutation(replacePlaybackSession(inputs, index, true, playbackMode.value));
  if (!snapshot) return;
  clearRemotePlaybackQueue();
  await playPlaybackSessionCurrent(snapshot);
}

function selectCollection(collectionId: string) {
  navigateTo({ section: "collection", pluginId: null, collectionId });
}

async function playCollectionFromSidebar(collection: MusicCollectionSummary) {
  selectCollection(collection.id);
  const generation = ++sidebarPlaybackGeneration;
  if (!collection.itemCount) {
    showCollectionNotice(t("{name} has no tracks to play.", { name: collection.name }));
    return;
  }
  await nextTick();
  if (
    generation !== sidebarPlaybackGeneration
    || activeSection.value !== "collection"
    || activeCollectionId.value !== collection.id
  ) {
    return;
  }
  await collectionBrowser.value?.startCollection(collection.id);
}

async function playLocalMusicFromSidebar() {
  selectSection("local");
  const generation = ++sidebarPlaybackGeneration;
  await nextTick();
  if (generation !== sidebarPlaybackGeneration || activeSection.value !== "local") return;
  await libraryBrowser.value?.startRandomTrack();
}

function locationsMatch(left: AppLocation, right: AppLocation) {
  return left.section === right.section
    && left.pluginId === right.pluginId
    && left.collectionId === right.collectionId;
}

function applyLocation(location: AppLocation) {
  libraryBrowser.value?.rememberScroll();
  collectionBrowser.value?.rememberScroll();
  immersive.value = false;
  settingsQuery.value = "";
  pendingSetting = "";
  activeSection.value = location.section;
  activePluginId.value = location.pluginId;
  activeCollectionId.value = location.collectionId;
  sidebarOpen.value = false;
}

function navigateTo(location: AppLocation) {
  const current = navigationHistory[navigationHistoryIndex];
  if (current && locationsMatch(current, location)) {
    applyLocation(location);
    return;
  }

  navigationHistory.splice(navigationHistoryIndex + 1);
  navigationHistory.push(location);
  navigationHistoryIndex = navigationHistory.length - 1;
  applyLocation(location);
}

function replaceCurrentLocation(location: AppLocation) {
  navigationHistory[navigationHistoryIndex] = location;
  applyLocation(location);
}

function isLocationAvailable(location: AppLocation) {
  if (location.section === "plugin") {
    return enabledPlugins.value.some((plugin) => plugin.id === location.pluginId);
  }
  if (location.section === "collection") {
    return musicCollections.value.some((collection) => collection.id === location.collectionId);
  }
  return true;
}

function moveThroughNavigationHistory(direction: -1 | 1) {
  let nextIndex = navigationHistoryIndex + direction;
  while (
    nextIndex >= 0
    && nextIndex < navigationHistory.length
    && !isLocationAvailable(navigationHistory[nextIndex])
  ) {
    nextIndex += direction;
  }
  if (nextIndex < 0 || nextIndex >= navigationHistory.length) return;

  navigationHistoryIndex = nextIndex;
  applyLocation(navigationHistory[navigationHistoryIndex]);
}

function isMouseNavigationButton(event: MouseEvent) {
  return event.button === MOUSE_BACK_BUTTON || event.button === MOUSE_FORWARD_BUTTON;
}

function suppressMouseNavigationDefault(event: MouseEvent) {
  if (isMouseNavigationButton(event)) event.preventDefault();
}

function handleMouseNavigation(event: MouseEvent) {
  if (!isMouseNavigationButton(event)) return;
  event.preventDefault();
  moveThroughNavigationHistory(event.button === MOUSE_BACK_BUTTON ? -1 : 1);
}

async function loadPluginNavigation() {
  try {
    updatePluginRecords(await listPlugins());
  } catch (error) {
    appError.value = normalizeError(error);
  }
}

async function loadAudioSourceNavigation() {
  try {
    updateAudioSourceRecords(await listAudioSources());
  } catch (error) {
    appError.value = normalizeError(error);
  }
}

async function loadCollectionNavigation() {
  try {
    const collections = await listMusicCollections();
    musicCollections.value = Array.isArray(collections) ? orderedCollections(collections) : [];
    if (
      activeSection.value === "collection"
      && !musicCollections.value.some((collection) => collection.id === activeCollectionId.value)
    ) {
      replaceCurrentLocation({ section: "local", pluginId: null, collectionId: null });
    }
  } catch (error) {
    appError.value = normalizeError(error);
  }
}

function updateCollectionSummary(collection: MusicCollectionSummary) {
  const index = musicCollections.value.findIndex((candidate) => candidate.id === collection.id);
  if (index < 0) {
    musicCollections.value = [...musicCollections.value, collection];
  } else {
    const next = [...musicCollections.value];
    next[index] = collection;
    musicCollections.value = next;
  }
  collectionRefreshKey.value += 1;
}

function openCreateCollection(seed: CollectionSeed = { kind: "empty" }) {
  collectionPickerSeed.value = null;
  collectionNameDialog.value = { intent: "create", seed };
  collectionName.value = "";
  collectionMode.value = "manual";
  smartCollectionRules.value = [createDefaultSmartCollectionRule()];
  collectionActionError.value = null;
  closeSidebarContextMenus();
  void nextTick(() => collectionNameInput.value?.focus());
}

function openRenameCollection(collection: MusicCollectionSummary) {
  collectionNameDialog.value = { intent: "rename", collectionId: collection.id };
  collectionName.value = collection.name;
  collectionActionError.value = null;
  closeSidebarContextMenus();
  void nextTick(() => {
    collectionNameInput.value?.focus();
    collectionNameInput.value?.select();
  });
}

function openCollectionPicker(seed: Exclude<CollectionSeed, { kind: "empty" }>) {
  const options = availableCollectionTargets(seed);
  if (!options.length) {
    openCreateCollection(seed);
    return;
  }
  collectionPickerSeed.value = seed;
  selectedCollectionId.value = options[0].id;
  collectionActionError.value = null;
}

function collectionPickerOptions() {
  const seed = collectionPickerSeed.value;
  return seed && seed.kind !== "empty" ? availableCollectionTargets(seed) : [];
}

function availableCollectionTargets(seed: Exclude<CollectionSeed, { kind: "empty" }>) {
  return musicCollections.value.filter((collection) =>
    !collection.smartRules
    && (seed.kind !== "collection" || collection.id !== seed.sourceCollectionId),
  );
}

function addSmartCollectionRule() {
  smartCollectionRules.value = [
    ...smartCollectionRules.value,
    createDefaultSmartCollectionRule(),
  ];
}

function removeSmartCollectionRule(index: number) {
  if (smartCollectionRules.value.length === 1) return;
  smartCollectionRules.value = smartCollectionRules.value.filter(
    (_, ruleIndex) => ruleIndex !== index,
  );
}

function updateSmartCollectionRuleField(rule: SmartCollectionRule) {
  resetSmartCollectionRuleOperator(rule);
}

function smartCollectionValuePlaceholder(rule: SmartCollectionRule) {
  if (rule.operator === "matchesRegex" || rule.operator === "doesNotMatchRegex") {
    return t("Regular expression");
  }
  if (rule.field === "rating") return "5";
  return isNumericSmartCollectionField(rule.field) ? "2000" : t("Value");
}

function addLocalSelectionToCollection(source: LocalCollectionSelection) {
  openCollectionPicker({ kind: "local", ...source });
}

function createCollectionFromLocalSelection(source: LocalCollectionSelection) {
  openCreateCollection({ kind: "local", ...source });
}

function addCollectionItemsToCollection(source: CollectionItemSelection) {
  if (source.itemIds.length) openCollectionPicker({ kind: "collection", ...source });
}

function createCollectionFromCollectionItems(source: CollectionItemSelection) {
  if (source.itemIds.length) openCreateCollection({ kind: "collection", ...source });
}

function closeCollectionDialogs() {
  if (collectionActionBusy.value) return;
  collectionPickerSeed.value = null;
  collectionNameDialog.value = null;
  collectionDeleteTarget.value = null;
  collectionActionError.value = null;
}

function createCollectionFromPicker() {
  const seed = collectionPickerSeed.value;
  if (seed && seed.kind !== "empty") openCreateCollection(seed);
}

async function submitCollectionName() {
  const dialog = collectionNameDialog.value;
  if (!dialog || collectionActionBusy.value) return;
  collectionActionBusy.value = true;
  collectionActionError.value = null;

  let created: MusicCollectionSummary | null = null;
  try {
    if (dialog.intent === "rename") {
      const renamed = await renameMusicCollection(dialog.collectionId, collectionName.value);
      updateCollectionSummary(renamed);
      collectionNameDialog.value = null;
      showCollectionNotice(t("Renamed Collection to {name}.", { name: renamed.name }));
      return;
    }

    const smartRules = creatingSmartCollection.value
      ? {
          rules: smartCollectionRules.value.map((rule) => ({
            ...rule,
            value: rule.value.trim(),
          })),
        }
      : null;
    created = await createMusicCollection(collectionName.value, smartRules);
    const mutation = await addCollectionSeed(created.id, dialog.seed);
    updateCollectionSummary(mutation?.collection ?? created);
    collectionsExpanded.value = true;
    collectionNameDialog.value = null;
    selectCollection(created.id);
    showCollectionNotice(
      mutation
        ? collectionMutationMessage(mutation, created.name)
        : t("Created {name}.", { name: created.name }),
    );
  } catch (error) {
    if (created) {
      await deleteMusicCollection(created.id).catch(() => undefined);
    }
    collectionActionError.value = normalizeError(error);
  } finally {
    collectionActionBusy.value = false;
  }
}

async function confirmCollectionAdd() {
  const seed = collectionPickerSeed.value;
  if (!seed || seed.kind === "empty" || !selectedCollectionId.value) return;
  collectionActionBusy.value = true;
  collectionActionError.value = null;
  try {
    const mutation = await addCollectionSeed(selectedCollectionId.value, seed);
    if (!mutation) return;
    updateCollectionSummary(mutation.collection);
    collectionPickerSeed.value = null;
    collectionsExpanded.value = true;
    showCollectionNotice(collectionMutationMessage(mutation, mutation.collection.name));
  } catch (error) {
    collectionActionError.value = normalizeError(error);
  } finally {
    collectionActionBusy.value = false;
  }
}

function addCollectionSeed(collectionId: string, seed: CollectionSeed) {
  if (seed.kind === "local") {
    return addLocalSelectionToMusicCollection(collectionId, seed);
  }
  if (seed.kind === "collection") {
    return addMusicCollectionItemsToMusicCollection(collectionId, seed);
  }
  return Promise.resolve<MusicCollectionMutation | null>(null);
}

function collectionSeedCount(seed: CollectionSeed | null) {
  if (!seed || seed.kind === "empty") return 0;
  if (seed.kind === "collection") return seed.itemIds.length;
  if (seed.selection.selectAll) return null;
  return seed.selection.ranges.reduce(
    (total, range) => total + Math.abs(range.end - range.start) + 1,
    0,
  );
}

function collectionMutationMessage(
  mutation: MusicCollectionMutation,
  collectionNameValue: string,
) {
  if (!mutation.added) {
    return t("The selected tracks are already in {name}.", { name: collectionNameValue });
  }
  const duplicateSuffix = mutation.skipped
    ? t(
        mutation.skipped === 1
          ? " {count} duplicate was skipped."
          : " {count} duplicates were skipped.",
        { count: mutation.skipped },
      )
    : "";
  return t(
    mutation.added === 1
      ? "Added {count} track to {name}.{duplicates}"
      : "Added {count} tracks to {name}.{duplicates}",
    {
      count: mutation.added,
      name: collectionNameValue,
      duplicates: duplicateSuffix,
    },
  );
}

async function undoCollectionRemoval() {
  const collectionId = undoCollectionId.value;
  if (!collectionId) return;
  undoCollectionId.value = null;
  try {
    const mutation = await invoke<MusicCollectionMutation>(TAURI_COMMANDS.undoMusicCollectionRemoval, { collectionId });
    updateCollectionSummary(mutation.collection);
    showCollectionNotice(t("Tracks restored"));
  } catch (error) {
    showCollectionNotice(normalizeError(error));
  }
}

function showCollectionNotice(message: string, undoId: string | null = null) {
  undoCollectionId.value = undoId;
  collectionNotice.value = message;
  if (collectionNoticeTimer) clearTimeout(collectionNoticeTimer);
  collectionNoticeTimer = setTimeout(() => {
    collectionNotice.value = null;
    collectionNoticeTimer = null;
    undoCollectionId.value = null;
  }, undoId ? 8_000 : 4_000);
}

function openLocalMusicContextMenu(event: MouseEvent) {
  event.preventDefault();
  collectionContextMenu.value = null;
  localMusicContextMenu.value = viewportMenuPosition(event.clientX, event.clientY, 220, 96);
}

function openCollectionContextMenu(event: MouseEvent, collectionId: string) {
  event.preventDefault();
  localMusicContextMenu.value = null;
  collectionContextMenu.value = {
    ...viewportMenuPosition(event.clientX, event.clientY, 224, 152),
    collectionId,
  };
}

function closeSidebarContextMenus() {
  localMusicContextMenu.value = null;
  collectionContextMenu.value = null;
}

function collectionForContextMenu() {
  return musicCollections.value.find(
    (collection) => collection.id === collectionContextMenu.value?.collectionId,
  ) ?? null;
}

function renameContextCollection() {
  const collection = collectionForContextMenu();
  if (collection) openRenameCollection(collection);
}

function deleteContextCollection() {
  const collection = collectionForContextMenu();
  if (collection) requestCollectionDelete(collection);
}

function requestCollectionDelete(collection: MusicCollectionSummary) {
  collectionDeleteTarget.value = collection;
  closeSidebarContextMenus();
}

async function confirmCollectionDelete() {
  const collection = collectionDeleteTarget.value;
  if (!collection || collectionActionBusy.value) return;
  collectionActionBusy.value = true;
  collectionActionError.value = null;
  try {
    await deleteMusicCollection(collection.id);
    musicCollections.value = musicCollections.value.filter(
      (candidate) => candidate.id !== collection.id,
    );
    collectionViews.delete(collection.id);
    if (activeCollectionId.value === collection.id) {
      replaceCurrentLocation({ section: "local", pluginId: null, collectionId: null });
    }
    collectionDeleteTarget.value = null;
    showCollectionNotice(t("Deleted {name}.", { name: collection.name }));
  } catch (error) {
    collectionActionError.value = normalizeError(error);
  } finally {
    collectionActionBusy.value = false;
  }
}

function handleCollectionDragOver(event: DragEvent, collectionId: string) {
  if (draggedCollection.value) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    collectionDropTargetId.value = collectionId;
    return;
  }
  if (musicCollections.value.find((collection) => collection.id === collectionId)?.smartRules) {
    return;
  }
  const types = event.dataTransfer ? Array.from(event.dataTransfer.types) : [];
  if (!types.includes(COLLECTION_DRAG_TYPE)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  collectionDropTargetId.value = collectionId;
}

function handleCollectionDragLeave(event: DragEvent, collectionId: string) {
  const currentTarget = event.currentTarget;
  if (
    currentTarget instanceof Element
    && event.relatedTarget instanceof Node
    && currentTarget.contains(event.relatedTarget)
  ) {
    return;
  }
  if (collectionDropTargetId.value === collectionId) collectionDropTargetId.value = null;
}

async function handleCollectionDrop(event: DragEvent, collectionId: string) {
  event.preventDefault();
  collectionDropTargetId.value = null;
  if (draggedCollection.value) {
    moveCollection(draggedCollection.value, musicCollections.value.findIndex((item) => item.id === collectionId));
    endCollectionDrag();
    return;
  }
  if (musicCollections.value.find((collection) => collection.id === collectionId)?.smartRules) {
    return;
  }
  const payload = readCollectionDragPayload(event.dataTransfer);
  if (!payload) return;
  try {
    const mutation = await addCollectionSeed(collectionId, payload);
    if (!mutation) return;
    updateCollectionSummary(mutation.collection);
    showCollectionNotice(collectionMutationMessage(mutation, mutation.collection.name));
  } catch (error) {
    appError.value = normalizeError(error);
  }
}

function updatePluginRecords(records: PluginRecord[]) {
  pluginRecords.value = records;
  onlineMusicConfig.invalidateChannels();
  if (
    activeSection.value === "plugin" &&
    !records.some((plugin) => plugin.id === activePluginId.value && plugin.enabled)
  ) {
    replaceCurrentLocation({ section: "plugins", pluginId: null, collectionId: null });
  }
}

function updateAudioSourceRecords(records: AudioSourceRecord[]) {
  audioSourceRecords.value = records;
  invalidateOnlinePlaybackCaches();
  cancelOnlinePreload();
  const sourceOptions = buildAudioSourceOptions(records);
  if (!sourceOptions.some((source) => source.value === playbackAudioSourceId.value)) {
    playbackAudioSourceId.value = sourceOptions[0]?.value ?? "";
  }
}

async function applyTheme(theme: ThemePreference, coverUrl: string | null) {
  if (typeof document === "undefined") {
    return;
  }

  const generation = ++dynamicThemeGeneration;
  const root = document.documentElement;
  clearCoverTheme(root);
  dynamicThemeStatus.value = theme === "dynamic"
    ? coverUrl ? "loading" : "waiting"
    : "idle";

  if (theme === "system" || theme === "dynamic") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.dataset.theme = theme;
  }

  if (theme !== "dynamic" || !coverUrl) {
    return;
  }

  const coverTheme = await extractCoverTheme(coverUrl);
  if (
    generation !== dynamicThemeGeneration
    || themePreference.value !== "dynamic"
    || nowPlayingCoverUrl.value !== coverUrl
  ) {
    return;
  }
  if (coverTheme) {
    applyCoverTheme(root, coverTheme);
    dynamicThemeStatus.value = "active";
  } else {
    dynamicThemeStatus.value = "unavailable";
  }
}

function resetUiPreferences() {
  languagePreference.value = DEFAULT_UI_PREFERENCES.locale;
  themePreference.value = DEFAULT_UI_PREFERENCES.theme;
  playbackAudioSourceId.value = DEFAULT_UI_PREFERENCES.audioSourceId;
  volume.value = DEFAULT_UI_PREFERENCES.volume;
  playbackMode.value = DEFAULT_UI_PREFERENCES.playbackMode;
  resetNowPlayingLyricsPreferences();
  resetDesktopLyricsPreferences();
}

function updateNowPlayingLyricsPreferences(
  patch: Partial<NowPlayingLyricsPreferences>,
) {
  nowPlayingLyricsPreferences.value = parseNowPlayingLyricsPreferences({
    ...nowPlayingLyricsPreferences.value,
    ...patch,
  });
}

function resetNowPlayingLyricsPreferences() {
  nowPlayingLyricsPreferences.value = {
    ...DEFAULT_NOW_PLAYING_LYRICS_PREFERENCES,
  };
}

function updateDesktopLyricsPreferences(patch: Partial<DesktopLyricsPreferences>) {
  desktopLyricsPreferences.value = parseDesktopLyricsPreferences({
    ...desktopLyricsPreferences.value,
    ...patch,
  });
}

function resetDesktopLyricsPreferences() {
  desktopLyricsPreferences.value = { ...DEFAULT_DESKTOP_LYRICS_PREFERENCES };
}

function toggleDesktopLyrics() {
  updateDesktopLyricsPreferences({ enabled: !desktopLyricsPreferences.value.enabled });
}

function resetPlaybackDetails(
  coverUrl: string | null,
  remoteQuery: TrackLyricsQuery | null = null,
) {
  playbackDetailsGeneration += 1;
  nowPlayingCoverUrl.value = coverUrl;
  activeLyrics.value = null;
  activeRemoteLyricsQuery.value = remoteQuery;
  lyricsError.value = null;
  isLoadingLyrics.value = false;
  return playbackDetailsGeneration;
}

async function loadLocalTrackPlaybackDetails(track: LocalTrack, reset = true) {
  const lastChange = coverChange.value;
  const generation = reset
    ? resetPlaybackDetails(null)
    : ++playbackDetailsGeneration;
  isLoadingLyrics.value = true;
  lyricsError.value = null;

  try {
    const details = await invoke<LocalTrackPlaybackDetails>(
      TAURI_COMMANDS.localTrackPlaybackDetails,
      { trackId: track.id },
    );
    if (generation !== playbackDetailsGeneration || activeTrack.value?.id !== track.id) {
      return;
    }
    if (lastChange === coverChange.value) nowPlayingCoverUrl.value = details.coverDataUrl;
    activeLyrics.value = details.lyrics;
    lyricsError.value = details.lyricsError;
  } catch (error) {
    if (generation === playbackDetailsGeneration && activeTrack.value?.id === track.id) {
      lyricsError.value = normalizeError(error);
    }
  } finally {
    if (generation === playbackDetailsGeneration) {
      isLoadingLyrics.value = false;
    }
  }
}

async function loadRemoteTrackLyrics(
  query: TrackLyricsQuery,
  coverUrl: string | null,
  reset = true,
) {
  const generation = reset
    ? resetPlaybackDetails(coverUrl, query)
    : ++playbackDetailsGeneration;
  activeRemoteLyricsQuery.value = query;
  isLoadingLyrics.value = true;
  lyricsError.value = null;

  try {
    const lyrics = await invoke<ResolvedLyrics | null>(TAURI_COMMANDS.resolveRemoteTrackLyrics, {
      query,
    });
    if (generation !== playbackDetailsGeneration || activeTrack.value) {
      return;
    }
    activeLyrics.value = lyrics;
  } catch (error) {
    if (generation === playbackDetailsGeneration && !activeTrack.value) {
      lyricsError.value = normalizeError(error);
    }
  } finally {
    if (generation === playbackDetailsGeneration) {
      isLoadingLyrics.value = false;
    }
  }
}

function retryLyrics() {
  if (activeTrack.value) {
    void loadLocalTrackPlaybackDetails(activeTrack.value, false);
  } else if (activeRemoteLyricsQuery.value) {
    void loadRemoteTrackLyrics(
      activeRemoteLyricsQuery.value,
      nowPlayingCoverUrl.value,
      false,
    );
  }
}

function beginPlaybackRequest() {
  playbackRequestGeneration += 1;
  return playbackRequestGeneration;
}

function ownsPlaybackRequest(generation: number) {
  return generation === playbackRequestGeneration;
}

function ownsOnlinePlaybackRequest(
  generation: number,
  controller: AbortController,
) {
  return ownsPlaybackRequest(generation)
    && !controller.signal.aborted
    && onlinePlaybackController === controller;
}

function applyPlaybackSessionSnapshot(snapshot: PlaybackSessionSnapshot) {
  if (playbackSession.value && snapshot.revision < playbackSession.value.revision) return null;
  playbackSession.value = snapshot;
  if (playbackMode.value !== snapshot.mode) playbackMode.value = snapshot.mode;
  if (snapshot.current && snapshot.current.id !== activePlaybackEntryId.value && snapshot.paused) {
    showRestoredPlaybackItem(snapshot.current);
  }
  return snapshot;
}

function showRestoredPlaybackItem(item: PlaybackQueueItem) {
  activePlaybackEntryId.value = item.id;
  if (item.kind === "local") {
    activeTrack.value = item.track;
    activeOnlineTrack.value = null;
    activeRemoteTitle.value = null;
    const generation = resetPlaybackDetails(null);
    const lastChange = coverChange.value;
    void invoke<string | null>(TAURI_COMMANDS.localTrackCoverDataUrl, { trackId: item.track.id })
      .then((url) => {
        if (generation === playbackDetailsGeneration && lastChange === coverChange.value) nowPlayingCoverUrl.value = url;
      }).catch(() => undefined);
    return;
  }
  activeTrack.value = null;
  activeOnlineTrack.value = item.track;
  activeRemoteTitle.value = item.track.title;
  resetPlaybackDetails(item.track.coverUrl);
}

async function initializePlaybackSession() {
  try {
    const desiredMode = playbackMode.value;
    let snapshot = await getPlaybackSession();
    if (!snapshot) return;
    if (snapshot.revision === 0 && snapshot.mode !== desiredMode) {
      snapshot = await setPlaybackSessionMode(desiredMode);
    }
    applyPlaybackSessionSnapshot(snapshot);
  } catch (error) {
    appError.value = normalizeError(error);
  }
}

async function loadMorePlaybackQueueItems() {
  if (!canLoadMorePlaybackQueue.value || playbackSessionLoading.value) return;
  playbackSessionLoading.value = true;
  try {
    const current = playbackSession.value;
    if (!current) return;
    const page = await getPlaybackSession(
      current.upcoming.length,
      PLAYBACK_QUEUE_PAGE_SIZE,
    );
    if (playbackSession.value?.revision !== current.revision) return;
    if (page.revision !== current.revision) {
      applyPlaybackSessionSnapshot(await getPlaybackSession());
      return;
    }
    playbackSession.value = {
      ...page,
      upcoming: [...current.upcoming, ...page.upcoming],
      upcomingOffset: 0,
    };
  } catch (error) {
    appError.value = normalizeError(error);
  } finally {
    playbackSessionLoading.value = false;
  }
}

async function applyPlaybackSessionMutation(
  mutation: Promise<PlaybackSessionSnapshot>,
) {
  try {
    return applyPlaybackSessionSnapshot(await mutation);
  } catch (error) {
    appError.value = normalizeError(error);
    return null;
  }
}

async function queueLocalTracks(tracks: LocalTrack[]) {
  await queuePlaybackInputs(tracks.map(localPlaybackInput));
}

async function queueOnlineTracks(tracks: OnlineTrack[]) {
  await queuePlaybackInputs(tracks.map(onlinePlaybackInput));
}

async function queueCollectionTracks(items: MusicCollectionItem[]) {
  await queuePlaybackInputs(
    items.flatMap((item) => {
      const input = playbackTrackInputFromCollectionItem(item);
      return input ? [input] : [];
    }),
  );
}

async function queuePlaybackInputs(tracks: PlaybackTrackInput[]) {
  if (!tracks.length) return;
  const hadCurrent = Boolean(playbackSession.value?.current);
  let snapshot = await applyPlaybackSessionMutation(playNextInPlaybackSession(tracks));
  if (!snapshot || hadCurrent || snapshot.current) return;
  snapshot = await applyPlaybackSessionMutation(nextPlaybackSessionItem());
  if (snapshot) await playPlaybackSessionCurrent(snapshot);
}

async function clearUpcomingPlaybackQueue() {
  clearRemoteQueueContinuation();
  await applyPlaybackSessionMutation(clearPlaybackSessionUpcoming());
}

async function removePlaybackQueueItem(index: number) {
  const snapshot = await applyPlaybackSessionMutation(removePlaybackSessionItem(index));
  if (snapshot) scheduleNextOnlinePreload();
}

async function movePlaybackQueueItem(from: number, to: number) {
  const snapshot = await applyPlaybackSessionMutation(movePlaybackSessionItem(from, to));
  if (snapshot) scheduleNextOnlinePreload();
}

async function playDisplayedPlaybackQueueItem(index: number) {
  const snapshot = await applyPlaybackSessionMutation(selectPlaybackSessionItem(index));
  if (snapshot) await playPlaybackSessionCurrent(snapshot);
}

async function playPlaybackSessionCurrent(
  snapshot: PlaybackSessionSnapshot,
  initialPosition = 0,
) {
  const item = snapshot.current;
  if (!item || item.id !== playbackSession.value?.current?.id) return false;
  const generation = beginPlaybackRequest();
  activePlaybackEntryId.value = item.id;
  let played = false;
  if (item.kind === "local") {
    activeOnlineTrack.value = null;
    onlinePlaybackController?.abort();
    resolvingOnlineTrackKey.value = null;
    activeOnlineCacheId = undefined;
    played = await playTrack(item.track, generation, initialPosition);
  } else {
    activeTrack.value = null;
    played = await playStandaloneOnlineTrack(item.track, generation, initialPosition);
  }
  if (!ownsPlaybackRequest(generation) || item.id !== playbackSession.value?.current?.id) return false;
  if (!played) {
    await skipFailedPlaybackSessionItem();
    return false;
  }
  const started = await applyPlaybackSessionMutation(markPlaybackSessionStarted());
  if (started) {
    recentPlaybackId.value = item.id;
    scheduleNextOnlinePreload();
    if (started.streamOpen && started.upcoming.length <= 1) {
      void loadMoreRemoteQueue();
    }
  }
  return true;
}

async function skipFailedPlaybackSessionItem() {
  const failedId = activePlaybackEntryId.value;
  if (!failedId || failedId === failingPlaybackEntryId || failedId !== playbackSession.value?.current?.id) return;
  failingPlaybackEntryId = failedId;
  const snapshot = await applyPlaybackSessionMutation(failPlaybackSessionCurrent());
  if (failingPlaybackEntryId === failedId) failingPlaybackEntryId = null;
  if (!snapshot || snapshot.current?.id === failedId || snapshot.consecutiveFailures >= 3) return;
  await playPlaybackSessionCurrent(snapshot);
}

async function playTrack(track: LocalTrack, generation: number, initialPosition: number) {
  sampleListeningTime();
  isPreparingPlayback.value = true;
  appError.value = null;

  try {
    const source = await invoke<MediaSource>(TAURI_COMMANDS.localTrackMediaSource, {
      trackId: track.id,
    });
    if (!ownsPlaybackRequest(generation)) return false;

    activeTrack.value = track;
    activeRemoteTitle.value = null;
    activeRemoteQuality.value = null;
    audioUrl.value = convertFileSrc(source.filePath);
    resetListeningSession();
    void loadLocalTrackPlaybackDetails(track);

    await nextTick();
    if (!ownsPlaybackRequest(generation)) return false;
    const audio = audioElement.value;
    if (audio) {
      audio.volume = volume.value;
      if (initialPosition) audio.currentTime = initialPosition;
      await audio.play();
      if (!ownsPlaybackRequest(generation)) return false;
      isPlaying.value = true;
      return true;
    }
    return false;
  } catch (error) {
    if (!ownsPlaybackRequest(generation)) return false;
    appError.value = normalizeError(error);
    isPlaying.value = false;
    return false;
  } finally {
    if (ownsPlaybackRequest(generation)) {
      isPreparingPlayback.value = false;
    }
  }
}

async function handleLibraryPlaybackQueue(queue: LibraryPlaybackQueue, autoplay: boolean) {
  const snapshot = await applyPlaybackSessionMutation(
    replaceLocalPlaybackSession(queue, autoplay, playbackMode.value),
  );
  if (!snapshot) return;
  if (autoplay) {
    clearRemotePlaybackQueue();
    await playPlaybackSessionCurrent(snapshot);
  } else {
    clearRemoteQueueContinuation();
  }
}

function clearRemotePlaybackQueue() {
  clearRemoteQueueContinuation();
  onlinePlaybackController?.abort();
  onlinePlaybackController = null;
  resolvingOnlineTrackKey.value = null;
  activeOnlineTrack.value = null;
  activeRemoteQuality.value = null;
  activeOnlineAudioSourceId.value = null;
  activeOnlineChannelId.value = null;
  activeOnlineAttemptKey.value = null;
  activeOnlineCacheId = undefined;
  sourceChangeMessage.value = null;
  if (sourceChangeMessageTimer) {
    clearTimeout(sourceChangeMessageTimer);
    sourceChangeMessageTimer = null;
  }
}

function clearRemoteQueueContinuation() {
  remoteQueueGeneration += 1;
  cancelOnlinePreload();
  remoteQueueLoadMore.value = null;
  pendingRemoteQueueLoad = null;
}

function updateLibrarySummary(summary: { libraryTotal: number }) {
  libraryTrackCount.value = summary.libraryTotal;
}

function showLibraryError(message: string) {
  appError.value = message;
}

function favoriteActiveOnlineTrack() {
  const track = activeOnlineTrack.value;
  if (track) void onlineMusic.value?.addToFavorites(track);
}

function addActiveOnlineTrackToPlaylist() {
  closePlaybackOptionsMenu();
  const track = activeOnlineTrack.value;
  immersive.value = false;
  if (track) void onlineMusic.value?.openPlaylistPicker(track);
}

function downloadActiveOnlineTrack() {
  closePlaybackOptionsMenu();
  const track = activeOnlineTrack.value;
  if (track) void onlineMusic.value?.downloadTrack(track);
}

function closePlaybackOptionsMenu() {
  playbackOptionsMenu.value?.removeAttribute("open");
}

function handlePlaybackOptionsOutsideClick(event: MouseEvent) {
  const menu = playbackOptionsMenu.value;
  if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) {
    closePlaybackOptionsMenu();
  }
}

function changePlaybackAudioSource(audioSourceId: string) {
  const track = activeOnlineTrack.value;
  const shouldReload = Boolean(
    track && audioSourceId !== activeOnlineAudioSourceId.value,
  );
  playbackAudioSourceId.value = audioSourceId;
  cancelOnlinePreload();
  closePlaybackOptionsMenu();
  if (track && shouldReload) {
    clearFailedOnlinePlayback(track.key);
    clearOnlinePlaybackFailures(track.key);
    void reloadActiveOnlinePlayback(t("Changing audio source"));
  }
}

function changePlaybackQuality(quality: SourceQuality) {
  const previousQuality = playbackQuality.value;
  const track = activeOnlineTrack.value;
  const shouldReload = Boolean(
    track && quality !== activeRemoteQuality.value,
  );
  playbackQuality.value = quality;
  cancelOnlinePreload();
  closePlaybackOptionsMenu();
  if (quality !== previousQuality) {
    void persistPlaybackQuality(quality, previousQuality);
  }
  if (track && shouldReload) {
    clearFailedOnlinePlayback(track.key);
    clearOnlinePlaybackFailures(track.key);
    void reloadActiveOnlinePlayback(t("Changing audio quality"));
  }
}

async function persistPlaybackQuality(
  quality: SourceQuality,
  previousQuality: SourceQuality,
) {
  try {
    const { settings } = await onlineMusicConfig.load();
    if (settings.playbackQuality === quality) return;
    const updated = await updateOnlineMusicSettings({ ...settings, playbackQuality: quality });
    handleOnlineMusicSettingsChanged(updated);
  } catch (error) {
    if (playbackQuality.value === quality) playbackQuality.value = previousQuality;
    appError.value = normalizeError(error);
  }
}

async function handleOnlinePlayRequest(
  track: OnlineTrack,
  queue: OnlineTrack[],
  index: number,
  appendable: boolean,
  loadMore?: OnlineQueueLoadMore,
) {
  remoteQueueGeneration += 1;
  cancelOnlinePreload();
  clearFailedOnlinePlayback(track.key);
  clearOnlinePlaybackFailures(track.key);
  const targetIndex = index >= 0 ? index : queue.findIndex((item) => item.key === track.key);
  remoteQueueLoadMore.value = loadMore ?? null;
  pendingRemoteQueueLoad = null;
  const snapshot = await applyPlaybackSessionMutation(
    replacePlaybackSession(
      queue.map(onlinePlaybackInput),
      Math.max(0, targetIndex),
      true,
      playbackMode.value,
      appendable && Boolean(loadMore),
    ),
  );
  if (snapshot) await playPlaybackSessionCurrent(snapshot);
}

async function handleCollectionPlayback(
  items: MusicCollectionItem[],
  index: number,
  autoplay = true,
) {
  if (!items[index]) return;
  const tracks = items.flatMap((item) => {
    const input = playbackTrackInputFromCollectionItem(item);
    return input ? [input] : [];
  });
  const startIndex = items.slice(0, index).reduce((count, item) =>
    count + (playbackTrackInputFromCollectionItem(item) ? 1 : 0), 0);
  const snapshot = await applyPlaybackSessionMutation(
    replacePlaybackSession(tracks, startIndex, autoplay, playbackMode.value),
  );
  if (!snapshot) return;
  if (autoplay) {
    clearRemotePlaybackQueue();
    await playPlaybackSessionCurrent(snapshot);
  } else {
    clearRemoteQueueContinuation();
  }
}

async function resolveConfiguredOnlinePlayback(
  track: OnlineTrack,
  signal: AbortSignal,
  requireEnabledChannel: boolean,
  preload = false,
  bypassResolvedCache = false,
) {
  const { settings, channels } = await onlineMusicConfig.load();
  audioSourceSelectionModeGeneration += 1;
  audioSourceSelectionMode.value = settings.audioSourceSelectionMode;
  const enabledChannels = new Set(channels.map((channel) => channel.id));
  const candidates = requireEnabledChannel
    ? track.candidates.filter((candidate) => enabledChannels.has(candidate.channelId))
    : track.candidates;
  if (!candidates.length) {
    throw new Error(t("Playback is unavailable from the configured Audio Sources."));
  }
  const resolvedTrack = candidates === track.candidates ? track : { ...track, candidates };
  return resolveOnlineTrack({
    track: resolvedTrack,
    audioSources: audioSourceRecords.value,
    settings,
    selectedAudioSourceId: playbackAudioSourceId.value,
    quality: playbackQuality.value,
    signal,
    excludedAttempts: activeFailedAttempts(track.key),
    excludedUrls: activeFailedUrls(track.key),
    probe: preload ? preloadMediaUrl : undefined,
    cacheFailures: !preload,
    bypassResolvedCache,
  });
}

function handleOnlineMusicSettingsChanged(
  settings: OnlineMusicSettings,
) {
  audioSourceSelectionModeGeneration += 1;
  audioSourceSelectionMode.value = settings.audioSourceSelectionMode;
  playbackQuality.value = settings.playbackQuality;
  cancelOnlinePreload();
  onlineMusicConfig.updateSettings(settings);
  onlineMusic.value?.updateSettings(settings);
}

function nextOnlineQueueEntryForPreload() {
  const entry = playbackSession.value?.upcoming[0];
  return entry?.kind === "online" ? entry : null;
}

function scheduleNextOnlinePreload(delayMs = 750) {
  if (!isPlaying.value) return;
  const entry = nextOnlineQueueEntryForPreload();
  if (!entry || preloadedOnlinePlayback?.entryId === entry.id) return;
  if (onlinePreloadTimer) clearTimeout(onlinePreloadTimer);
  onlinePreloadTimer = window.setTimeout(() => {
    onlinePreloadTimer = null;
    void preloadOnlineQueueTrack(entry);
  }, delayMs);
}

async function preloadOnlineQueueTrack(entry: Extract<PlaybackQueueItem, { kind: "online" }>, refresh = false) {
  const track = entry.track;
  if (entry.id !== nextOnlineQueueEntryForPreload()?.id) return;
  onlinePreloadController?.abort();
  const controller = new AbortController();
  onlinePreloadController = controller;
  try {
    const playback = await resolveConfiguredOnlinePlayback(
      track,
      controller.signal,
      true,
      true,
      refresh,
    );
    if (
      controller.signal.aborted
      || onlinePreloadController !== controller
      || entry.id !== nextOnlineQueueEntryForPreload()?.id
    ) {
      clearPreloadedMedia();
      return;
    }
    clearPreloadedMedia(playback.url);
    preloadedOnlinePlayback = { entryId: entry.id, playback, preparedAt: Date.now() };
  } catch (error) {
    clearPreloadedMedia();
    if (!(error instanceof DOMException && error.name === "AbortError")) {
      preloadedOnlinePlayback = null;
    }
  } finally {
    if (onlinePreloadController === controller) onlinePreloadController = null;
  }
}

function takePreloadedOnlinePlayback(entryId: string | number, track: OnlineTrack) {
  const prepared = preloadedOnlinePlayback;
  if (!prepared || prepared.entryId !== entryId || prepared.playback.track.key !== track.key) {
    return null;
  }
  preloadedOnlinePlayback = null;
  onlinePreloadController?.abort();
  onlinePreloadController = null;
  return prepared.playback;
}

function cancelOnlinePreload() {
  if (onlinePreloadTimer) clearTimeout(onlinePreloadTimer);
  onlinePreloadTimer = null;
  onlinePreloadController?.abort();
  onlinePreloadController = null;
  preloadedOnlinePlayback = null;
  clearPreloadedMedia();
}

async function playStandaloneOnlineTrack(
  track: OnlineTrack,
  generation: number,
  initialPosition: number,
) {
  onlinePlaybackController?.abort();
  const controller = new AbortController();
  onlinePlaybackController = controller;
  resolvingOnlineTrackKey.value = track.key;
  isPreparingPlayback.value = true;
  appError.value = null;

  try {
    const prepared = activePlaybackEntryId.value
      ? takePreloadedOnlinePlayback(activePlaybackEntryId.value, track)
      : null;
    const playback = prepared
      ?? await resolveConfiguredOnlinePlayback(track, controller.signal, false);
    if (!ownsOnlinePlaybackRequest(generation, controller)) return false;
    try {
      return await applyOnlinePlayback(playback, generation, initialPosition);
    } catch (error) {
      if (
        !ownsOnlinePlaybackRequest(generation, controller)
        || (error instanceof DOMException && ["AbortError", "NotAllowedError"].includes(error.name))
      ) throw error;
      await recordOnlinePlaybackFailure(track);
      if (!ownsOnlinePlaybackRequest(generation, controller)) return false;
      const retry = await resolveConfiguredOnlinePlayback(track, controller.signal, false);
      return await applyOnlinePlayback(retry, generation, initialPosition);
    }
  } catch (error) {
    if (
      ownsPlaybackRequest(generation)
      && !(error instanceof DOMException && error.name === "AbortError")
    ) {
      appError.value = playbackErrorMessage(error);
    }
    return false;
  } finally {
    if (ownsOnlinePlaybackRequest(generation, controller)) {
      resolvingOnlineTrackKey.value = null;
      isPreparingPlayback.value = false;
    }
  }
}

async function applyOnlinePlayback(
  playback: OnlinePlayback,
  generation: number,
  initialPosition = 0,
) {
  if (!ownsPlaybackRequest(generation)) return false;
  sampleListeningTime();
  activeTrack.value = null;
  activeOnlineTrack.value = playback.track;
  activeRemoteTitle.value = playback.track.title;
  activeRemoteQuality.value = playback.quality;
  activeOnlineAudioSourceId.value = playback.audioSourceId;
  activeOnlineChannelId.value = playback.candidate.channelId;
  activeOnlineAttemptKey.value = activeOnlineChannelId.value
    ? playbackAttemptKey(playback.audioSourceId, activeOnlineChannelId.value, playback.quality)
    : null;
  activeOnlineCacheId = playback.cacheId;
  audioUrl.value = playback.url;
  void loadRemoteTrackLyrics(
    {
      title: playback.track.title,
      artist: playback.track.artist || null,
      album: playback.track.album,
      durationSeconds: playback.track.durationSeconds,
      source: playback.candidate.sourceId,
      trackId: playback.candidate.id,
    },
    playback.track.coverUrl,
  );

  await nextTick();
  if (!ownsPlaybackRequest(generation)) return false;
  const audio = audioElement.value;
  if (audio) {
    audio.volume = volume.value;
    if (initialPosition) audio.currentTime = initialPosition;
    await audio.play();
    if (!ownsPlaybackRequest(generation)) return false;
    isPlaying.value = true;
    void cacheOnlinePlayback(playback);
  }
  return true;
}

async function togglePlayback() {
  const audio = audioElement.value;
  const session = playbackSession.value;
  if (session?.current && (!audio || audio.ended || activePlaybackEntryId.value !== session.current.id)) {
    await playPlaybackSessionCurrent(session, session.positionSeconds);
    return;
  }
  if (!session?.current && session?.canGoNext) {
    const snapshot = await applyPlaybackSessionMutation(nextPlaybackSessionItem(true));
    if (snapshot) await playPlaybackSessionCurrent(snapshot);
    return;
  }
  if (!audio) {
    if (activeSection.value === "collection") {
      await collectionBrowser.value?.startFirstTrack();
    } else {
      await libraryBrowser.value?.startFirstTrack();
    }
    return;
  }

  if (audio.paused) {
    await audio.play();
    isPlaying.value = true;
  } else {
    audio.pause();
    isPlaying.value = false;
  }
}

async function cyclePlaybackMode() {
  if (playbackSessionLoading.value) return;
  const mode = playbackMode.value === "sequential"
    ? "shuffle"
    : playbackMode.value === "shuffle" ? "repeat" : "sequential";
  playbackSessionLoading.value = true;
  const snapshot = await applyPlaybackSessionMutation(setPlaybackSessionMode(mode));
  playbackSessionLoading.value = false;
  if (snapshot) scheduleNextOnlinePreload();
}

async function playPreviousTrack() {
  if (!canGoPrevious.value) return;
  const snapshot = await applyPlaybackSessionMutation(previousPlaybackSessionItem());
  if (snapshot) await playPlaybackSessionCurrent(snapshot);
}

async function playNextTrack(manual = true) {
  if (!canGoNext.value) return;
  const generation = remoteQueueGeneration;
  const currentId = playbackSession.value?.current?.id;
  await appendRemoteQueueBatchIfNeeded();
  if (
    generation !== remoteQueueGeneration
    || currentId !== playbackSession.value?.current?.id
    || !canGoNext.value
  ) return;
  const snapshot = await applyPlaybackSessionMutation(nextPlaybackSessionItem(manual));
  if (snapshot && snapshot.current?.id !== currentId) await playPlaybackSessionCurrent(snapshot);
}

function loadMoreRemoteQueue() {
  if (pendingRemoteQueueLoad) return pendingRemoteQueueLoad;
  const loadMore = remoteQueueLoadMore.value;
  if (!loadMore) return Promise.resolve([]);

  const generation = remoteQueueGeneration;
  const load = loadMore()
    .then(async (tracks) => {
      if (generation === remoteQueueGeneration && tracks.length) {
        applyPlaybackSessionSnapshot(
          await appendPlaybackSessionStream(tracks.map(onlinePlaybackInput)),
        );
        scheduleNextOnlinePreload();
      } else if (generation === remoteQueueGeneration && !tracks.length) {
        applyPlaybackSessionSnapshot(await closePlaybackSessionStream());
      }
      return tracks;
    })
    .catch(() => []);
  pendingRemoteQueueLoad = load;
  void load.finally(() => {
    if (generation === remoteQueueGeneration && pendingRemoteQueueLoad === load) {
      pendingRemoteQueueLoad = null;
    }
  });
  return load;
}

async function appendRemoteQueueBatchIfNeeded() {
  if (
    remoteQueueLoadMore.value
    && playbackSession.value?.streamOpen
    && displayedPlaybackQueue.value.length <= 1
  ) {
    await loadMoreRemoteQueue();
  }
}

function updateVolume() {
  if (audioElement.value) {
    audioElement.value.volume = volume.value;
  }
}

function adjustVolume(delta: number) {
  volume.value = Math.round(Math.min(1, Math.max(0, volume.value + delta)) * 100) / 100;
}

function toggleMute() {
  if (volume.value > 0) {
    volumeBeforeMute = volume.value;
    volume.value = 0;
    return;
  }
  volume.value = Math.max(0.05, volumeBeforeMute);
}

async function onAudioEnded() {
  pauseListeningTime();
  isPlaying.value = false;
  isPlaybackWaiting.value = false;
  playbackPosition.value = playbackDuration.value;
  await playNextTrack(false);
}

function onAudioPause() {
  pauseListeningTime();
  isPlaying.value = false;
  isPlaybackWaiting.value = false;
  void setPlaybackSessionPaused(true).then(applyPlaybackSessionSnapshot).catch(() => {});
}

function onAudioPlay() {
  isPlaying.value = true;
  isPlaybackWaiting.value = false;
  void setPlaybackSessionPaused(false).then(applyPlaybackSessionSnapshot).catch(() => {});
  if (activeTrack.value) {
    playCountTracker.start(performance.now());
  }
}

function onAudioWaiting() {
  pauseListeningTime();
  isPlaybackWaiting.value = true;
}

function onAudioPlaying() {
  isPlaybackWaiting.value = false;
  scheduleNextOnlinePreload();
  if (activeTrack.value) {
    playCountTracker.start(performance.now());
  }
}

function onAudioLoadedMetadata() {
  syncPlaybackTimeline();
}

function onAudioTimeUpdate() {
  sampleListeningTime();
  syncPlaybackTimeline();
  if (
    preloadedOnlinePlayback
    && playbackDuration.value > 0
    && playbackDuration.value - playbackPosition.value <= 30
    && Date.now() - preloadedOnlinePlayback.preparedAt > 90_000
  ) {
    const entry = nextOnlineQueueEntryForPreload();
    cancelOnlinePreload();
    if (entry) void preloadOnlineQueueTrack(entry, true);
  }
  const currentSecond = Math.floor(playbackPosition.value);
  if (Math.abs(currentSecond - lastPersistedPlaybackSecond) >= 5) {
    persistPlaybackProgress();
  }
}

function persistPlaybackProgress() {
  const entryId = activePlaybackEntryId.value;
  const audio = audioElement.value;
  if (!entryId || !audio || isPreparingPlayback.value || entryId !== playbackSession.value?.current?.id) return;
  lastPersistedPlaybackSecond = Math.floor(audio.currentTime);
  void savePlaybackSessionProgress(entryId, audio.currentTime).catch((error) => {
    appError.value = normalizeError(error);
  });
}

function resetListeningSession() {
  playCountTracker.reset();
}

function sampleListeningTime() {
  const track = activeTrack.value;
  if (!track) {
    return;
  }
  const duration = playbackDuration.value || track.durationSeconds || 0;
  if (
    playCountTracker.sample(
      performance.now(),
      duration,
      audioElement.value?.playbackRate || 1,
    )
  ) {
    void recordPlayCount(track);
  }
}

function pauseListeningTime() {
  const track = activeTrack.value;
  if (!track) {
    return;
  }
  const duration = playbackDuration.value || track.durationSeconds || 0;
  if (
    playCountTracker.pause(
      performance.now(),
      duration,
      audioElement.value?.playbackRate || 1,
    )
  ) {
    void recordPlayCount(track);
  }
}

async function recordPlayCount(track: LocalTrack) {
  try {
    const playCount = await invoke<number>(TAURI_COMMANDS.incrementLocalTrackPlayCount, {
      trackId: track.id,
    });
    libraryBrowser.value?.updatePlayCount(track.id, playCount);
    collectionBrowser.value?.updatePlayCount(track.id, playCount);
    if (activeTrack.value?.id === track.id) {
      activeTrack.value = { ...activeTrack.value, playCount };
    }
  } catch (error) {
    appError.value = normalizeError(error);
  }
}

function syncPlaybackTimeline() {
  const audio = audioElement.value;
  if (!audio) {
    return;
  }

  playbackPosition.value = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  playbackDuration.value = Number.isFinite(audio.duration) ? audio.duration : 0;
}

function seekPlaybackTo(position: number) {
  const audio = audioElement.value;
  if (!audio || playbackDuration.value <= 0 || !Number.isFinite(position)) {
    return;
  }

  const nextPosition = Math.min(playbackDuration.value, Math.max(0, position));
  audio.currentTime = nextPosition;
  playbackPosition.value = nextPosition;
  persistPlaybackProgress();
}

function seekPlaybackBy(offset: number) {
  if (!audioElement.value || playbackDuration.value <= 0) return false;
  seekPlaybackTo(playbackPosition.value + offset);
  return true;
}

async function onAudioError() {
  // During startup the pending play() promise handles the same media error.
  if (isPreparingPlayback.value || activePlaybackEntryId.value !== playbackSession.value?.current?.id) return;
  const wasPlaying = isPlaying.value;
  isPlaying.value = false;
  isPlaybackWaiting.value = false;
  if (activeOnlineTrack.value && activePlaybackEntryId.value) {
    const generation = playbackRequestGeneration;
    await recordOnlinePlaybackFailure(activeOnlineTrack.value);
    if (ownsPlaybackRequest(generation)) {
      await reloadActiveOnlinePlayback(t("Changing playback source"), wasPlaying);
    }
    return;
  }
  appError.value = t("Playback failed for the selected track.");
  if (activePlaybackEntryId.value) await skipFailedPlaybackSessionItem();
}

async function recordOnlinePlaybackFailure(track: OnlineTrack) {
  if (audioUrl.value) {
    failedOnlineUrls.set(`${track.key}::${audioUrl.value}`, true);
  }
  if (activeOnlineCacheId) {
    await removeCachedOnlinePlayback(activeOnlineCacheId);
  } else if (activeOnlineAttemptKey.value) {
    failedOnlineAttempts.set(
      `${track.key}::${activeOnlineAttemptKey.value}`,
      true,
    );
    reportOnlinePlaybackFailure(activeOnlineAttemptKey.value);
  }
}

async function reloadActiveOnlinePlayback(message: string, wasPlaying = isPlaying.value) {
  const track = activeOnlineTrack.value;
  if (!track) return;
  const priorPosition = playbackPosition.value;
  const priorDuration = playbackDuration.value || track.durationSeconds || 0;
  sourceChangeMessage.value = message;

  const generation = beginPlaybackRequest();
  const played = await playStandaloneOnlineTrack(track, generation, priorPosition);
  if (!ownsPlaybackRequest(generation)) return;
  if (!played) {
    sourceChangeMessage.value = null;
    if (activePlaybackEntryId.value) await skipFailedPlaybackSessionItem();
    return;
  }

  const nextDuration = playbackDuration.value || activeOnlineTrack.value?.durationSeconds || 0;
  if (audioElement.value && Math.abs(nextDuration - priorDuration) <= 3) {
    audioElement.value.currentTime = Math.min(priorPosition, Math.max(0, nextDuration - 0.25));
  }
  if (audioElement.value && !wasPlaying) {
    audioElement.value.pause();
    isPlaying.value = false;
  }
  if (sourceChangeMessageTimer) clearTimeout(sourceChangeMessageTimer);
  sourceChangeMessageTimer = window.setTimeout(() => {
    sourceChangeMessage.value = null;
    sourceChangeMessageTimer = null;
  }, 2_500);
}

function activeFailedAttempts(trackKey: string) {
  return new Set(
    failedOnlineAttempts
      .keysWhere((key) => key.startsWith(`${trackKey}::`))
      .map((key) => key.slice(trackKey.length + 2)),
  );
}

function activeFailedUrls(trackKey: string) {
  return new Set(
    failedOnlineUrls
      .keysWhere((key) => key.startsWith(`${trackKey}::`))
      .map((key) => key.slice(trackKey.length + 2)),
  );
}

function clearFailedOnlinePlayback(trackKey: string) {
  failedOnlineAttempts.deleteWhere((key) => key.startsWith(`${trackKey}::`));
  failedOnlineUrls.deleteWhere((key) => key.startsWith(`${trackKey}::`));
}

function trackSubtitle(track: LocalTrack) {
  return [track.artist, track.album].filter(Boolean).join(" - ") || track.fileName;
}

</script>

<template>
  <div
    class="drawer app-shell overflow-hidden bg-base-200 text-base-content min-[1200px]:drawer-open"
    :style="{ '--sidebar-width': `${layout.sidebar}px`, '--panel-width': `${layout.panel}px` }"
    :class="{ 'compact-navigation': layout.compact, 'details-hidden': layout.hidePanel }"
  >
    <input id="app-sidebar" v-model="sidebarOpen" :disabled="immersive" type="checkbox" class="drawer-toggle" />

    <div class="drawer-content flex h-full min-h-0 min-w-0 flex-col">
      <div class="relative flex min-h-0 flex-1 flex-col">
      <header :inert="immersive" class="navbar app-header z-30 shrink-0 flex-wrap gap-y-2 border-b border-base-300 bg-base-100 px-3 sm:px-4 lg:px-6">
        <div class="navbar-start min-w-0 flex-1 gap-2 sm:gap-3">
          <label
            for="app-sidebar"
            class="btn btn-square btn-ghost btn-sm drawer-button min-[1200px]:hidden"
            role="button"
            tabindex="0"
            :aria-label="t('Open navigation')"
            :title="t('Open navigation')"
            @keydown.enter.prevent="sidebarOpen = true"
            @keydown.space.prevent="sidebarOpen = true"
          >
            <Menu :size="19" aria-hidden="true" />
          </label>
          <button
            type="button" class="btn btn-square btn-ghost btn-sm hidden min-[1200px]:inline-flex"
            :aria-label="layout.compact ? t('Expand navigation') : t('Collapse navigation')"
            :title="layout.compact ? t('Expand navigation') : t('Collapse navigation')"
            @click="layout.compact = !layout.compact"
          >
            <PanelLeftOpen v-if="layout.compact" :size="18" />
            <PanelLeftClose v-else :size="18" />
          </button>
          <div class="min-w-0">
            <h1 class="truncate text-base font-semibold leading-tight sm:text-lg">
              {{ currentSectionLabel }}
            </h1>
          </div>
        </div>

        <div v-if="activeSection === 'local'" class="navbar-end w-auto gap-2">
          <button
            class="btn btn-sm"
            type="button"
            :disabled="isChoosingFolder || scanStatus.isRunning"
            @click="chooseFolder"
          >
            <FolderOpen :size="16" aria-hidden="true" />
            <span class="hidden sm:inline">{{ t("Folder") }}</span>
          </button>
        </div>

        <div v-else-if="activeSection === 'collection' && activeCollection" class="navbar-end w-auto gap-1">
          <button class="btn btn-square btn-ghost btn-sm" :aria-label="t('Change collection cover')" :title="t('Change collection cover')" @click="collectionCover = activeCollection">
            <img v-if="activeCollection.coverUrl" :src="activeCollection.coverUrl" class="size-7 rounded object-cover" alt="" />
            <ImagePlus v-else :size="16" />
          </button>
          <button
            class="btn btn-square btn-ghost btn-sm"
            type="button"
            :aria-label="t('Rename Collection')"
            :title="t('Rename Collection')"
            @click="openRenameCollection(activeCollection)"
          >
            <Pencil :size="16" aria-hidden="true" />
          </button>
          <button
            class="btn btn-square btn-ghost btn-sm text-error"
            type="button"
            :aria-label="t('Delete Collection')"
            :title="t('Delete Collection')"
            @click="requestCollectionDelete(activeCollection)"
          >
            <Trash2 :size="16" aria-hidden="true" />
          </button>
        </div>

        <div v-else-if="activeSection === 'settings'" class="navbar-end w-auto">
          <button class="btn btn-ghost btn-sm" type="button" @click="resetUiPreferences">
            <RotateCcw :size="16" aria-hidden="true" />
            <span class="hidden sm:inline">{{ t("Reset") }}</span>
          </button>
        </div>
        <div v-show="activeSection === 'sources' || activeSection === 'plugins'" ref="managerActions" class="flex w-full flex-wrap items-center gap-2 md:w-auto"></div>
        <button
          v-if="hasDetailsPanel" type="button" class="btn btn-square btn-ghost btn-sm ml-2 hidden min-[1000px]:inline-flex"
          :aria-label="layout.hidePanel ? t('Show now playing') : t('Hide now playing')"
          :title="layout.hidePanel ? t('Show now playing') : t('Hide now playing')"
          @click="layout.hidePanel = !layout.hidePanel"
        >
          <PanelRightOpen v-if="layout.hidePanel" :size="18" />
          <PanelRightClose v-else :size="18" />
        </button>
      </header>

      <main
        :inert="immersive"
        class="min-h-0 flex-1"
        :class="activeSection === 'local' || activeSection === 'collection' ? 'overflow-hidden' : 'overflow-y-auto'"
      >
        <section
          v-show="activeSection === 'local' || activeSection === 'collection'"
          class="mx-auto flex h-full min-h-0 w-full flex-col gap-4 px-4 py-4 lg:px-6"
        >
          <div v-if="appError" role="alert" class="alert alert-error">
            <AlertCircle :size="18" aria-hidden="true" />
            <span class="min-w-0 flex-1">{{ appError }}</span>
            <button
              class="btn btn-square btn-ghost btn-sm"
              type="button"
              :aria-label="t('Dismiss error')"
              :title="t('Dismiss error')"
              @click="appError = null"
            >
              <X :size="16" aria-hidden="true" />
            </button>
          </div>

          <div class="music-workspace grid min-h-0 flex-1 grid-cols-1 gap-4">
            <KeepAlive>
              <LibraryBrowser
                v-if="activeSection === 'local'"
                ref="libraryBrowser"
                :active-track-id="activeTrack?.id ?? null"
                :is-playing="isPlaying"
                :scan-status="scanStatus"
                :scan-message="scanMessage"
                @playback-queue="handleLibraryPlaybackQueue"
                @queue-tracks="queueLocalTracks"
                @add-to-collection="addLocalSelectionToCollection"
                @create-collection="createCollectionFromLocalSelection"
                @summary="updateLibrarySummary"
                @error="showLibraryError"
              />
            </KeepAlive>
            <KeepAlive :max="2">
              <CollectionBrowser
                v-if="activeSection === 'collection' && activeCollection"
                :key="activeCollection.id"
                :views="collectionViews"
                ref="collectionBrowser"
                :collection-id="activeCollection.id"
                :refresh-key="collectionRefreshKey"
                :active-local-track-id="activeTrack?.id ?? null"
                :active-online-track="activeOnlineTrack"
                :is-playing="isPlaying"
                @play="handleCollectionPlayback"
                @queue-tracks="queueCollectionTracks"
                @add-to-collection="addCollectionItemsToCollection"
                @create-collection="createCollectionFromCollectionItems"
                @changed="updateCollectionSummary"
                @removed="showCollectionNotice"
                @error="showLibraryError"
              />
            </KeepAlive>

            <aside v-if="!layout.hidePanel && (activeSection === 'local' || activeSection === 'collection')" class="relative hidden min-h-0 flex-col min-[1000px]:flex">
              <PanelResizeHandle v-model="layout.panel" reverse :min="240" :max="480" :label="t('Resize now playing')" class="-left-3 hidden min-[1000px]:block" />
              <NowPlayingPanel v-bind="panelProps" fill-height />
            </aside>
          </div>
        </section>

        <section
          v-if="activeSection === 'sources'"
          class="mx-auto w-full max-w-7xl px-4 py-5 lg:px-6"
        >
          <div v-if="appError" role="alert" class="alert alert-error mb-4">
            <AlertCircle :size="18" aria-hidden="true" />
            <span class="min-w-0 flex-1">{{ appError }}</span>
            <button
              class="btn btn-square btn-ghost btn-sm"
              type="button"
              :aria-label="t('Dismiss error')"
              @click="appError = null"
            >
              <X :size="16" aria-hidden="true" />
            </button>
          </div>
          <AudioSourceManager :actions-target="managerActions" @sources-changed="updateAudioSourceRecords" />
        </section>

        <section v-if="activeSection === 'recent'" class="mx-auto max-w-4xl px-4 py-4">
          <div v-if="appError" role="alert" class="alert alert-error">{{ appError }}</div>
          <p v-if="!recentItems.length" class="py-16 text-center text-sm text-muted">{{ t("No recently played tracks") }}</p>
          <ul v-else class="list divide-y divide-base-300 rounded bg-base-100">
            <li v-for="(item, index) in recentItems" :key="item.id">
              <button class="list-row w-full items-center text-left hover:bg-base-200" @click="playRecent(index)">
                <PlaybackQueueArtwork :item="item" />
                <span class="min-w-0">
                  <span class="block truncate text-sm font-medium">{{ playbackQueueItemTitle(item) }}</span>
                  <span class="block truncate text-xs text-muted">{{ playbackQueueItemSubtitle(item) }}</span>
                </span>
                <Play :size="16" />
              </button>
            </li>
          </ul>
        </section>

        <section
          v-show="activeSection === 'online' || activeSection === 'downloads'"
          class="mx-auto flex min-h-full w-full max-w-7xl flex-col gap-4 px-4 py-4 lg:px-6"
        >
          <div v-if="appError" role="alert" class="alert alert-error py-2">
            <AlertCircle :size="17" aria-hidden="true" />
            <span class="min-w-0 flex-1 whitespace-pre-line text-sm">{{ appError }}</span>
            <button
              class="btn btn-square btn-ghost btn-sm"
              type="button"
              :aria-label="t('Dismiss playback error')"
              @click="appError = null"
            >
              <X :size="16" aria-hidden="true" />
            </button>
          </div>
          <div
            class="grid min-w-0 items-start gap-4 grid-cols-1" :class="{ 'music-workspace': activeSection === 'online' }"
          >
            <OnlineMusic
              ref="onlineMusic"
              class="min-w-0 min-[1000px]:col-start-1 min-[1000px]:row-start-1"
              :is-active="activeSection === 'online'"
              :downloads="activeSection === 'downloads'"
              @open-downloads="selectSection('downloads')"
              @open-search="selectSection('online')"
              :audio-sources="audioSourceRecords"
              :selected-audio-source-id="playbackAudioSourceId"
              :active-online-track="activeOnlineTrack"
              :resolving-online-track-key="resolvingOnlineTrackKey"
              :is-playing="isPlaying"
              :local-music-folder="selectedFolder"
              @play-request="handleOnlinePlayRequest"
              @queue-tracks="queueOnlineTracks"
              @open-audio-sources="selectSection('sources')"
              @open-plugin="selectPlugin"
          @toggle-playback="togglePlayback"
            />
            <aside v-if="activeSection === 'online'" class="details-panel relative min-w-0 min-[1000px]:sticky min-[1000px]:top-4">
              <PanelResizeHandle v-model="layout.panel" reverse :min="240" :max="480" :label="t('Resize now playing')" class="-left-3 hidden min-[1000px]:block" />
              <NowPlayingPanel v-bind="panelProps" />
            </aside>
          </div>
        </section>

        <section
          v-if="activeSection === 'plugin' && activePlugin"
          class="mx-auto grid w-full max-w-7xl gap-4 px-4 py-4 lg:px-6"
          :class="activePlugin.id === NETEASE_PLUGIN_ID || activePlugin.id === KUGOU_PLUGIN_ID
            ? ''
            : 'music-workspace grid-cols-1'"
        >
          <NeteaseSource
            v-if="activePlugin.id === NETEASE_PLUGIN_ID"
            class="min-w-0 xl:col-start-1 xl:row-start-1"
            v-model:playback-source="playbackAudioSourceId"
            :audio-sources="availableAudioSources"
            :automatic-source-selection="automaticAudioSourceSelection"
            @open-plugins="selectSection('plugins')"
            @open-audio-sources="selectSection('sources')"
          />
          <KugouSource
            v-else-if="activePlugin.id === KUGOU_PLUGIN_ID"
            class="min-w-0 xl:col-start-1 xl:row-start-1"
            v-model:playback-source="playbackAudioSourceId"
            :audio-sources="availableAudioSources"
            :automatic-source-selection="automaticAudioSourceSelection"
            @open-plugins="selectSection('plugins')"
            @open-audio-sources="selectSection('sources')"
          />
          <PluginWorkspace
            v-else
            class="min-w-0 self-start xl:col-start-1 xl:row-start-1"
            :plugin="activePlugin"
            @open-plugins="selectSection('plugins')"
          />
          <aside v-if="hasDetailsPanel" class="details-panel relative min-w-0">
            <PanelResizeHandle v-model="layout.panel" reverse :min="240" :max="480" :label="t('Resize now playing')" class="-left-3 hidden min-[1000px]:block" />
            <NowPlayingPanel v-bind="panelProps" />
          </aside>
        </section>

        <section
          v-if="activeSection === 'plugins'"
          class="mx-auto w-full max-w-7xl px-4 py-5 lg:px-6"
        >
          <PluginManager :actions-target="managerActions" @plugins-changed="updatePluginRecords" />
        </section>

        <section
          v-if="activeSection === 'settings'"
          class="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-5 lg:px-6"
        >
          <div class="flex flex-col gap-2" @keydown.esc="settingsQuery = ''">
            <label class="input input-sm w-full">
              <Search :size="16" aria-hidden="true" />
              <input
                v-model="settingsQuery" type="search" autocomplete="off"
                :aria-label="t('Search settings')" :placeholder="t('Search settings')"
                @keydown.enter.prevent="!$event.isComposing && settingsResults.length && openSetting(settingsResults[0])"
              />
            </label>
            <ul v-if="settingsResults.length" class="menu max-h-64 w-full flex-nowrap overflow-y-auto rounded bg-base-100" :aria-label="t('Search results')">
              <li v-for="result in settingsResults" :key="result.target">
                <button type="button" class="flex justify-between" @click="openSetting(result)">
                  {{ t(result.label) }}
                  <span class="shrink-0 text-xs text-muted">{{ t(result.tab.label) }}</span>
                </button>
              </li>
            </ul>
            <p v-else-if="settingsQuery.trim()" class="text-sm text-muted" role="status">{{ t("No matching settings") }}</p>
          </div>
          <div class="border-b border-base-300">
            <div
              role="tablist"
              :aria-label="t('Settings categories')"
              data-testid="settings-tabs"
              class="tabs tabs-border flex w-full flex-nowrap overflow-x-auto"
              @keydown="handleSettingsTabKeydown"
            >
              <button
                v-for="tab in settingsTabs"
                :id="settingsTabId(tab.id)"
                :key="tab.id"
                :data-settings-tab="tab.id"
                :class="{ 'tab-active': activeSettingsTab === tab.id }"
                :aria-controls="SETTINGS_PANEL_ID"
                :aria-selected="activeSettingsTab === tab.id"
                :tabindex="activeSettingsTab === tab.id ? 0 : -1"
                class="tab shrink-0 gap-2 px-3 text-sm"
                role="tab"
                type="button"
                @click="selectSettingsTab(tab.id)"
              >
                <component :is="tab.icon" :size="16" aria-hidden="true" />
                <span>{{ t(tab.label) }}</span>
              </button>
            </div>
          </div>

          <div
            :id="SETTINGS_PANEL_ID" ref="settingsPanel"
            :aria-labelledby="settingsTabId(activeSettingsTab)"
            class="flex min-w-0 flex-col gap-4"
            role="tabpanel"
          >
            <section
              v-if="activeSettingsTab === 'appearance'"
              class="overflow-hidden rounded border border-base-300 bg-base-100"
            >
              <div class="flex items-center gap-3 border-b border-base-300 px-4 py-3">
                <Palette :size="18" aria-hidden="true" />
                <h2 class="text-base font-semibold">{{ t("Appearance") }}</h2>
              </div>
              <div class="divide-y divide-base-300">
                <div class="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <label for="theme-preference" class="min-w-0">
                    <span class="block text-sm font-medium">{{ t("Theme") }}</span>
                    <span class="block text-xs text-muted">{{ t("Follow the device, current cover, or a fixed theme") }}</span>
                    <span
                      v-if="themePreference === 'dynamic'"
                      class="mt-1 flex items-center gap-1.5 text-xs text-muted"
                      role="status"
                    >
                      <span
                        class="status status-xs"
                        :class="{
                          'status-primary': dynamicThemeStatus === 'active',
                          'status-info': dynamicThemeStatus === 'loading',
                          'status-warning': dynamicThemeStatus === 'unavailable',
                          'status-neutral': dynamicThemeStatus === 'waiting',
                        }"
                        aria-hidden="true"
                      ></span>
                      <span v-if="dynamicThemeStatus === 'active'">{{ t("Cover colors active") }}</span>
                      <span v-else-if="dynamicThemeStatus === 'loading'">{{ t("Reading cover colors") }}</span>
                      <span v-else-if="dynamicThemeStatus === 'unavailable'">{{ t("Cover colors unavailable") }}</span>
                      <span v-else>{{ t("Waiting for cover art") }}</span>
                    </span>
                  </label>
                  <select
                    id="theme-preference"
                    v-model="themePreference"
                    class="select select-sm w-full sm:w-48"
                  >
                    <option
                      v-for="theme in THEME_MODE_OPTIONS"
                      :key="theme.value"
                      :value="theme.value"
                    >
                      {{ t(theme.label) }}
                    </option>
                    <optgroup
                      v-for="group in THEME_GROUPS"
                      :key="group.value"
                      :label="t(group.label)"
                    >
                      <option v-for="theme in group.options" :key="theme.value" :value="theme.value">
                        {{ t(theme.label) }}
                      </option>
                    </optgroup>
                  </select>
                </div>

                <div class="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <label for="language-preference" class="flex min-w-0 items-start gap-3">
                    <Languages class="mt-0.5 shrink-0 text-muted" :size="17" aria-hidden="true" />
                    <span>
                      <span class="block text-sm font-medium">{{ t("Language") }}</span>
                      <span class="block text-xs text-muted">{{ t("Choose the language used throughout Fika Music") }}</span>
                    </span>
                  </label>
                  <select
                    id="language-preference"
                    v-model="languagePreference"
                    class="select select-sm w-full sm:w-44"
                  >
                    <option v-for="option in LOCALE_OPTIONS" :key="option.value" :value="option.value">
                      {{ option.label }}
                    </option>
                  </select>
                </div>
              </div>
            </section>

            <section
              v-if="activeSettingsTab === 'playback'"
              class="overflow-hidden rounded border border-base-300 bg-base-100"
            >
              <div class="flex items-center gap-3 border-b border-base-300 px-4 py-3">
                <Headphones :size="18" aria-hidden="true" />
                <h2 class="text-base font-semibold">{{ t("Playback") }}</h2>
              </div>
              <div class="divide-y divide-base-300">
                <div class="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <label for="default-volume" class="min-w-0">
                    <span class="block text-sm font-medium">{{ t("Volume") }}</span>
                    <span class="block text-xs text-muted">{{ t("Applied to the current and next track") }}</span>
                  </label>
                  <div class="flex w-full items-center gap-3 sm:w-64">
                    <Volume2 :size="17" aria-hidden="true" />
                    <input
                      id="default-volume"
                      v-model.number="volume"
                      class="range range-sm min-h-6 min-w-0 flex-1"
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      @input="updateVolume"
                    />
                    <output class="w-10 text-right text-xs tabular-nums text-muted">
                      {{ volumePercent }}%
                    </output>
                  </div>
                </div>
              </div>
            </section>

            <template v-if="activeSettingsTab === 'shortcuts'">
              <section class="overflow-hidden rounded border border-base-300 bg-base-100">
                <div class="flex items-center gap-3 border-b border-base-300 px-4 py-3">
                  <Keyboard :size="18" aria-hidden="true" />
                  <h2 class="text-base font-semibold">{{ t("Keyboard shortcuts") }}</h2>
                </div>
                <div class="px-4 py-1">
                  <section
                    v-for="group in shortcutGroups"
                    :key="group.category"
                    class="py-3"
                  >
                    <h3 class="mb-1 text-xs font-semibold uppercase text-muted">
                      {{ t(group.category) }}
                    </h3>
                    <ul class="divide-y divide-base-300">
                      <li
                        v-for="shortcut in group.shortcuts"
                        :key="shortcut.id" :id="`shortcut-${shortcut.id}`" tabindex="-1"
                        class="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2 sm:flex-nowrap sm:gap-4"
                      >
                        <span class="min-w-0 text-sm">{{ t(shortcut.label) }}</span>
                        <span class="flex shrink-0 flex-wrap items-center justify-end gap-1">
                          <template
                            v-for="(binding, bindingIndex) in shortcutDisplayBindings(shortcut.id)"
                            :key="`${shortcut.id}-${bindingIndex}`"
                          >
                            <span v-if="bindingIndex > 0" class="px-1 text-xs text-muted">
                              {{ t("or") }}
                            </span>
                            <span class="flex items-center gap-1">
                              <template v-for="(key, keyIndex) in binding" :key="`${key}-${keyIndex}`">
                                <span v-if="keyIndex > 0" class="text-xs text-muted" aria-hidden="true">+</span>
                                <kbd class="kbd kbd-sm">{{ key }}</kbd>
                              </template>
                            </span>
                          </template>
                        </span>
                      </li>
                    </ul>
                  </section>
                </div>
              </section>

              <SystemShortcutSettings id="system-shortcuts" tabindex="-1"
                :applying-action="applyingGlobalShortcut"
                :available="globalShortcuts.available"
                :bindings="globalShortcutBindings"
                :capture-error="globalShortcutCaptureError"
                :errors="globalShortcutErrors"
                :recording-action="recordingGlobalShortcut"
                @clear="clearGlobalShortcut"
                @record="startGlobalShortcutRecording"
              />
            </template>

            <section
              v-if="activeSettingsTab === 'library'"
              class="overflow-hidden rounded border border-base-300 bg-base-100"
            >
              <div class="flex items-center gap-3 border-b border-base-300 px-4 py-3">
                <FolderOpen :size="18" aria-hidden="true" />
                <h2 class="text-base font-semibold">{{ t("Library") }}</h2>
              </div>
              <div class="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div class="min-w-0">
                  <div class="text-sm font-medium">{{ t("Music folder") }}</div>
                  <div class="truncate text-xs text-muted" :title="selectedFolder || undefined">
                    {{ selectedFolder || t("No folder selected") }}
                  </div>
                </div>
                <button
                  class="btn btn-sm shrink-0"
                  type="button"
                  id="music-folder"
                  :disabled="isChoosingFolder || scanStatus.isRunning"
                  @click="chooseFolder"
                >
                  <FolderOpen :size="16" aria-hidden="true" />
                  {{ t("Change folder") }}
                </button>
              </div>
            </section>

            <OnlineMusicSettingsPanel
              v-if="activeSettingsTab === 'online'"
              :audio-sources="audioSourceRecords"
              @ready="focusSetting"
              @settings-changed="handleOnlineMusicSettingsChanged"
            />

            <template v-if="activeSettingsTab === 'lyrics'">
              <NowPlayingLyricsSettings
                :preferences="nowPlayingLyricsPreferences"
                @update="updateNowPlayingLyricsPreferences"
                @reset="resetNowPlayingLyricsPreferences"
              />

              <DesktopLyricsSettings
                :preferences="desktopLyricsPreferences"
                @update="updateDesktopLyricsPreferences"
                @reset="resetDesktopLyricsPreferences"
              />
            </template>

            <AppUpdateSettings id="update-settings" tabindex="-1"
              v-if="activeSettingsTab === 'updates'"
              :current-version="appUpdater.currentVersion.value"
              :update="appUpdater.availableUpdate.value"
              :is-checking="appUpdater.isChecking.value"
              :is-installing="appUpdater.isInstalling.value"
              :has-checked="appUpdater.hasChecked.value"
              :restart-required="appUpdater.restartRequired.value"
              :downloaded-bytes="appUpdater.downloadedBytes.value"
              :total-bytes="appUpdater.totalBytes.value"
              :download-percent="appUpdater.downloadPercent.value"
              :error="appUpdater.error.value"
              @check="appUpdater.checkForUpdates()"
              @install="appUpdater.installUpdate()"
              @restart="appUpdater.restartApp()"
            />
          </div>
        </section>
      </main>
      <Transition name="immersive-motion" @before-leave="(element) => element.setAttribute('inert', '')">
        <section v-if="immersive" class="player-width absolute inset-y-0 right-0 z-[45] bg-base-100 pt-[var(--safe-area-top)]" :aria-label="t('Immersive player')">
          <button
            ref="exitPlayer" type="button" class="btn btn-circle btn-ghost absolute top-[calc(0.75rem+var(--safe-area-top))] left-3 z-10"
            :title="t('Exit immersive player')" :aria-label="t('Exit immersive player')" aria-keyshortcuts="Escape"
            @click="setImmersive(false)"
          >
            <ChevronDown :size="24" />
          </button>
          <NowPlayingPanel v-bind="panelProps" immersive />
        </section>
      </Transition>
      </div>

      <CoverDialog
        v-if="collectionCover"
        action="change"
        :title="collectionCover.name"
        :collection-id="collectionCover.id"
        :cover-url="collectionCover.coverUrl ?? null"
        @saved-collection="updateCollectionSummary"
        @close="collectionCover = null"
      />
      <CoverDialog
        v-if="coverAction"
        :action="coverAction" :title="activeTrack?.album || nowPlayingTitle"
        :track-id="activeTrack?.id" :cover-url="nowPlayingCoverUrl"
        @close="coverAction = null" @changed="updateCover"
      />

      <div
        v-if="appUpdater.notificationVisible.value && appUpdater.availableUpdate.value && activeSection !== 'settings'"
        class="app-update-notification fixed z-50 sm:w-96"
      >
        <div role="alert" class="alert alert-info alert-soft shadow-lg">
          <Download class="shrink-0" :size="19" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <div class="text-sm font-semibold">{{ t("Software update") }}</div>
            <div class="text-xs">
              {{ t("Version {version} is available", { version: appUpdater.availableUpdate.value.version }) }}
            </div>
          </div>
          <button class="btn btn-sm shrink-0" type="button" @click="openAppUpdateSettings">
            {{ t("View update") }}
          </button>
          <button
            class="btn btn-square btn-ghost btn-sm shrink-0"
            type="button"
            :aria-label="t('Dismiss update notification')"
            :title="t('Dismiss update notification')"
            @click="appUpdater.dismissNotification"
          >
            <X :size="16" aria-hidden="true" />
          </button>
        </div>
      </div>

    <PlaybackQueue
      :open="playbackQueueOpen"
      :current="playbackQueueCurrent"
      :items="displayedPlaybackQueue"
      :total="playbackQueueTotal"
      :loading="playbackSessionLoading"
      :can-load-more="canLoadMorePlaybackQueue"
        @close="playbackQueueOpen = false"
        @clear="clearUpcomingPlaybackQueue"
        @play="playDisplayedPlaybackQueueItem"
        @remove="removePlaybackQueueItem"
        @move="movePlaybackQueueItem"
      @load-more="loadMorePlaybackQueueItems"
      />

      <footer
        :class="{ 'player-width': immersive }"
        class="app-footer z-30 w-full shrink-0 self-end border-t border-base-300 bg-base-100/95 backdrop-blur"
        :aria-label="t('Playback bar')"
      >
        <div
          class="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(13rem,1.4fr)_auto] lg:grid-cols-[minmax(0,1fr)_minmax(15rem,1.5fr)_minmax(11rem,1fr)] lg:px-6"
        >
          <button
            ref="trackInfo" type="button" class="flex min-w-0 items-center gap-3 rounded text-left enabled:cursor-pointer enabled:hover:text-primary"
            data-testid="playback-track-info" :disabled="!hasTrack && !immersive"
            :title="immersive ? t('Exit immersive player') : t('Open immersive player')"
            :aria-expanded="immersive" @click="setImmersive(!immersive)"
          >
            <span class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded bg-base-200 sm:size-11">
              <img
                v-if="nowPlayingCoverUrl"
                class="size-full object-cover"
                :src="nowPlayingCoverUrl"
                alt=""
              />
              <Music2 v-else :size="21" aria-hidden="true" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium">{{ nowPlayingTitle }}</span>
              <span class="block truncate text-xs text-muted">{{ nowPlayingSubtitle }}</span>
              <span v-if="sourceChangeMessage" class="block truncate text-xs text-warning">{{ sourceChangeMessage }}</span>
            </span>
          </button>

          <div
            class="col-span-2 flex min-w-0 flex-col gap-1.5 md:col-span-1 md:col-start-2 md:row-start-1"
          >
            <div class="flex h-9 items-center justify-center gap-1">
              <div
                class="tooltip tooltip-top"
                :data-tip="t('{mode}; next: {next}', { mode: playbackModeLabel, next: nextPlaybackModeLabel })"
              >
                <button
                  class="btn btn-square btn-ghost btn-sm"
                  type="button"
                  :aria-label="t('Playback mode: {mode}. Change to {next}', { mode: playbackModeLabel, next: nextPlaybackModeLabel })"
                  :title="t('Playback mode: {mode}', { mode: playbackModeLabel })"
                  data-testid="playback-mode"
                  @click="cyclePlaybackMode"
                >
                  <ListOrdered v-if="playbackMode === 'sequential'" :size="16" aria-hidden="true" />
                  <Shuffle v-else-if="playbackMode === 'shuffle'" :size="16" aria-hidden="true" />
                  <Repeat2 v-else :size="16" aria-hidden="true" />
                </button>
              </div>

              <div class="tooltip tooltip-top" :data-tip="shortcutTitle(t('Previous'), 'previousTrack')">
                <button
                  class="btn btn-square btn-ghost btn-sm"
                  type="button"
                  :disabled="isPreparingPlayback || !canGoPrevious"
                  :aria-label="t('Previous track')"
                  :aria-keyshortcuts="appCommandAriaKeys('previousTrack')"
                  :title="shortcutTitle(t('Previous'), 'previousTrack')"
                  @click="playPreviousTrack"
                >
                  <SkipBack :size="17" aria-hidden="true" />
                </button>
              </div>

              <button
                class="btn btn-circle btn-neutral btn-sm mx-0.5 shrink-0"
                type="button"
                :disabled="!canTogglePlayback"
                :aria-label="isPlaying ? t('Pause playback') : t('Play playback')"
                :aria-keyshortcuts="appCommandAriaKeys('togglePlayback')"
                :title="shortcutTitle(isPlaying ? t('Pause') : t('Play'), 'togglePlayback')"
                @click="togglePlayback"
              >
                <RefreshCw v-if="isPreparingPlayback" class="animate-spin" :size="17" aria-hidden="true" />
                <Pause v-else-if="isPlaying" :size="17" aria-hidden="true" />
                <Play v-else :size="17" aria-hidden="true" />
              </button>

              <div class="tooltip tooltip-top" :data-tip="shortcutTitle(t('Next'), 'nextTrack')">
                <button
                  class="btn btn-square btn-ghost btn-sm"
                  type="button"
                  :disabled="isPreparingPlayback || !canGoNext"
                  :aria-label="t('Next track')"
                  :aria-keyshortcuts="appCommandAriaKeys('nextTrack')"
                  :title="shortcutTitle(t('Next'), 'nextTrack')"
              @click="playNextTrack()"
                >
                  <SkipForward :size="17" aria-hidden="true" />
                </button>
              </div>
            </div>

            <PlaybackTimeline
              :key="audioUrl || ''" :audio="audioElement" :position="playbackPosition" :duration="playbackDuration"
              :shortcuts="appCommandAriaKeys(['seekBackward', 'seekForward'])" @seek="seekPlaybackTo"
            />
          </div>

          <div
            class="col-start-2 row-start-1 flex shrink-0 items-center justify-end gap-1 md:col-start-3 lg:col-start-3 lg:row-start-1"
            data-testid="playback-actions"
          >
            <div class="tooltip tooltip-top" :data-tip="t('Playback queue')">
              <button
                class="btn btn-square btn-ghost btn-sm indicator"
                :class="{ 'btn-active': playbackQueueOpen }"
                type="button"
                :aria-label="t('Playback queue')"
                :aria-pressed="playbackQueueOpen"
                :title="t('Playback queue')"
                data-testid="playback-queue-toggle"
                @click="playbackQueueOpen = true"
              >
                <ListMusic :size="17" aria-hidden="true" />
                <span
                  v-if="playbackQueueTotal"
                  class="badge badge-primary badge-xs indicator-item"
                  aria-hidden="true"
                >
                  {{ playbackQueueTotal > 99 ? "99+" : playbackQueueTotal }}
                </span>
              </button>
            </div>

            <div
              class="tooltip tooltip-top hidden sm:block"
              :data-tip="desktopLyricsPreferences.enabled ? t('Hide desktop lyrics') : t('Show desktop lyrics')"
            >
              <button
                class="btn btn-square btn-ghost btn-sm"
                :class="{ 'btn-active': desktopLyricsPreferences.enabled }"
                type="button"
                :aria-label="desktopLyricsPreferences.enabled ? t('Hide desktop lyrics') : t('Show desktop lyrics')"
                :aria-pressed="desktopLyricsPreferences.enabled"
                :title="desktopLyricsPreferences.enabled ? t('Hide desktop lyrics') : t('Show desktop lyrics')"
                data-testid="desktop-lyrics-toggle"
                @click="toggleDesktopLyrics"
              >
                <Captions :size="16" aria-hidden="true" />
              </button>
            </div>

            <div v-if="activeOnlineTrackSupportsLibraryActions && activeOnlineTrack" class="tooltip tooltip-top" :data-tip="t('Add to My Favorite Music')">
              <button
                class="btn btn-square btn-ghost btn-sm"
                type="button"
                :disabled="activeOnlineFavoritePending"
                :aria-label="t('Add {title} to My Favorite Music', { title: activeOnlineTrack.title })"
                :aria-pressed="activeOnlineTrackIsFavorite"
                :title="t('Add to My Favorite Music')"
                @click="favoriteActiveOnlineTrack"
              >
                <RefreshCw v-if="activeOnlineFavoritePending" class="animate-spin" :size="16" aria-hidden="true" />
                <Heart
                  v-else
                  :class="{ 'text-error': activeOnlineTrackIsFavorite }"
                  :fill="activeOnlineTrackIsFavorite ? 'currentColor' : 'none'"
                  :size="16"
                  aria-hidden="true"
                />
              </button>
            </div>

            <div class="group relative">
              <button
                class="btn btn-square btn-ghost btn-sm"
                type="button"
                :aria-label="volume > 0 ? t('Mute') : t('Unmute')"
                :aria-keyshortcuts="appCommandAriaKeys('toggleMute')"
                :aria-valuetext="`${volumePercent}%`"
                :title="shortcutTitle(volume > 0 ? t('Mute') : t('Unmute'), 'toggleMute')"
                @click="toggleMute"
              >
                <VolumeX v-if="volume === 0" :size="17" aria-hidden="true" />
                <Volume2 v-else :size="17" aria-hidden="true" />
              </button>
              <div
                class="absolute bottom-full left-1/2 z-50 hidden -translate-x-1/2 flex-col pb-2 group-hover:flex group-focus-within:flex"
                data-testid="volume-popover"
              >
                <div class="flex h-36 w-12 flex-col items-center gap-2 rounded border border-base-300 bg-base-100 px-2 py-3 shadow-lg">
                  <output class="text-xs tabular-nums text-muted">{{ volumePercent }}</output>
                  <input
                    v-model.number="volume"
                    class="range range-sm range-vertical min-h-0 min-w-6 flex-1"
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    :aria-label="t('Volume')"
                    :aria-keyshortcuts="appCommandAriaKeys(['volumeDown', 'volumeUp'])"
                    :aria-valuetext="`${volumePercent}%`"
                    @input="updateVolume"
                  />
                </div>
              </div>
            </div>

            <details
              v-if="activeOnlineTrack || !hasTrack"
              ref="playbackOptionsMenu"
              class="dropdown dropdown-end dropdown-top"
              data-testid="playback-options-menu"
            >
              <summary
                class="btn btn-square btn-ghost btn-sm"
                :aria-label="t('More options')"
                :title="t('More options')"
              >
                <Ellipsis :size="18" aria-hidden="true" />
              </summary>
              <ul
                class="dropdown-content menu menu-sm z-50 mb-2 w-60 rounded border border-base-300 bg-base-100 p-2 shadow-lg"
                role="menu"
                :aria-label="t('More playback options')"
              >
                <li v-if="activeOnlineTrack">
                  <button
                    type="button"
                    :disabled="activeOnlineDownloadPending"
                    :aria-label="t('Download {title}', { title: activeOnlineTrack.title })"
                    @click="downloadActiveOnlineTrack"
                  >
                    <RefreshCw v-if="activeOnlineDownloadPending" class="animate-spin" :size="16" aria-hidden="true" />
                    <Download v-else :size="16" aria-hidden="true" />
                    <span>{{ t("Download") }}</span>
                  </button>
                </li>
                <li v-if="activeOnlineTrackSupportsLibraryActions && activeOnlineTrack">
                  <button
                    type="button"
                    :disabled="activeOnlinePlaylistPending"
                    :aria-label="t('Add {title} to a Playlist', { title: activeOnlineTrack.title })"
                    @click="addActiveOnlineTrackToPlaylist"
                  >
                    <RefreshCw v-if="activeOnlinePlaylistPending" class="animate-spin" :size="16" aria-hidden="true" />
                    <ListPlus v-else :size="16" aria-hidden="true" />
                    <span>{{ t("Add to Playlist") }}</span>
                  </button>
                </li>
                <li>
                  <details>
                    <summary>
                      <AudioLines :size="16" aria-hidden="true" />
                      <span>{{ t("Change Audio Source") }}</span>
                    </summary>
                    <ul>
                      <li
                        v-if="automaticAudioSourceSelection && availableAudioSources.length"
                        class="menu-disabled"
                      >
                        <span>
                          {{ t("Automatic") }} · {{ availableAudioSources.find((source) => source.value === activeOnlineAudioSourceId)?.label || t("Selecting") }}
                        </span>
                      </li>
                      <li v-if="!availableAudioSources.length" class="menu-disabled">
                        <span>{{ t("No Audio Sources available") }}</span>
                      </li>
                      <li
                        v-for="source in automaticAudioSourceSelection ? [] : availableAudioSources"
                        :key="source.value"
                      >
                        <button
                          type="button"
                          role="menuitemradio"
                          :aria-checked="currentPlaybackAudioSourceId === source.value"
                          :data-audio-source-id="source.value"
                          @click="changePlaybackAudioSource(source.value)"
                        >
                          <Check
                            v-if="currentPlaybackAudioSourceId === source.value"
                            class="shrink-0"
                            :size="16"
                            aria-hidden="true"
                          />
                          <span v-else class="size-4 shrink-0" aria-hidden="true"></span>
                          <span>{{ source.label }}</span>
                        </button>
                      </li>
                    </ul>
                  </details>
                </li>
                <li>
                  <details>
                    <summary>
                      <Gauge :size="16" aria-hidden="true" />
                      <span>{{ t("Change Quality") }}</span>
                    </summary>
                    <ul>
                      <li v-for="quality in STREAM_QUALITY_OPTIONS" :key="quality.value">
                        <button
                          type="button"
                          role="menuitemradio"
                          :aria-checked="currentPlaybackQuality === quality.value"
                          :data-stream-quality="quality.value"
                          @click="changePlaybackQuality(quality.value)"
                        >
                          <Check
                            v-if="currentPlaybackQuality === quality.value"
                            class="shrink-0"
                            :size="16"
                            aria-hidden="true"
                          />
                          <span v-else class="size-4 shrink-0" aria-hidden="true"></span>
                          <span>{{ quality.label }}</span>
                        </button>
                      </li>
                    </ul>
                  </details>
                </li>
              </ul>
            </details>
          </div>

          <audio
            v-if="audioUrl"
            ref="audioElement"
            class="hidden"
    :src="audioUrl"
            @durationchange="onAudioLoadedMetadata"
            @ended="onAudioEnded"
            @loadedmetadata="onAudioLoadedMetadata"
            @pause="onAudioPause"
            @play="onAudioPlay"
            @playing="onAudioPlaying"
            @timeupdate="onAudioTimeUpdate"
            @waiting="onAudioWaiting"
            @error="onAudioError"
          ></audio>
        </div>
      </footer>
    </div>

    <div class="drawer-side z-40" :inert="immersive">
      <label for="app-sidebar" :aria-label="t('Close navigation')" class="drawer-overlay"></label>
      <aside class="app-sidebar-panel relative flex h-full w-60 flex-col border-r border-base-300 bg-base-100">
        <PanelResizeHandle v-if="!layout.compact" v-model="layout.sidebar" :min="192" :max="360" :label="t('Resize navigation')" class="right-0 hidden min-[1200px]:block" />
        <div class="flex min-h-16 items-center gap-3 px-4">
          <img class="size-9 shrink-0" :src="fikaLogoUrl" alt="" />
          <div class="min-w-0 truncate text-base font-semibold leading-tight">Fika Music</div>
        </div>

        <nav class="flex min-h-0 flex-1 flex-col p-3" :aria-label="t('Primary navigation')">
          <ul
            class="menu menu-md min-h-0 w-full flex-1 flex-nowrap gap-1 overflow-y-auto p-0"
          >
            <li class="menu-title">{{ t("Music") }}</li>
            <li v-for="section in mainSections" :key="section.id">
              <button
                type="button" class="min-h-10"
                :data-section-id="section.id"
                :aria-label="t(section.label)" :title="t(section.label)"
                :class="{ 'menu-active': activeSection === section.id }"
                :aria-current="activeSection === section.id ? 'page' : undefined"
                @click="selectSection(section.id)"
                @dblclick="section.id === 'local' && playLocalMusicFromSidebar()"
                @contextmenu="section.id === 'local' && openLocalMusicContextMenu($event)"
              >
                <component :is="section.icon" :size="18" aria-hidden="true" />
                <span>{{ t(section.label) }}</span>
              </button>
            </li>
            <li class="mt-3">
              <div class="collection-heading flex items-center gap-1 px-2 py-0.5">
                <button
                  class="flex min-w-0 flex-1 items-center gap-1 text-xs font-medium text-muted"
                  :aria-label="collectionsExpanded ? t('Collapse Collections') : t('Expand Collections')"
                  :aria-expanded="collectionsExpanded"
                  :title="collectionsExpanded ? t('Collapse Collections') : t('Expand Collections')"
                  @click="collectionsExpanded = !collectionsExpanded"
                >
                  <ChevronRight class="transition-transform" :class="{ 'rotate-90': collectionsExpanded }" :size="15" />
                  <span class="truncate">{{ t("My Collections") }}</span>
                </button>
                <button class="btn btn-square btn-ghost btn-xs size-7" :aria-label="t('New Collection')" :title="t('New Collection')" @click="openCreateCollection()">
                  <Plus :size="15" />
                </button>
              </div>
            </li>
            <template v-if="collectionsExpanded">
              <li v-for="(collection, index) in musicCollections" :key="collection.id">
                <button
                  type="button" draggable="true" class="min-h-10 gap-2"
                  :class="{
                    'menu-active': activeCollectionId === collection.id,
                    'ring-2 ring-inset ring-primary bg-primary/15': collectionDropTargetId === collection.id && !draggedCollection,
                    'border-t-2 border-primary': collectionDropTargetId === collection.id && draggedCollection && draggedCollectionIndex > index,
                    'border-b-2 border-primary': collectionDropTargetId === collection.id && draggedCollection && draggedCollectionIndex < index,
                  }"
                  :aria-current="activeCollectionId === collection.id ? 'page' : undefined"
                  :data-collection-id="collection.id"
                  :aria-label="collection.name"
                  :title="collection.smartRules
                    ? t('{name} (Smart Collection, {count} tracks)', { name: collection.name, count: collection.itemCount })
                    : t('{name} ({count} tracks)', { name: collection.name, count: collection.itemCount })"
                  @click="selectCollection(collection.id)"
                  @dblclick="playCollectionFromSidebar(collection)"
                  @contextmenu="openCollectionContextMenu($event, collection.id)"
                  @dragstart="startCollectionDrag($event, collection.id)"
                  @dragend="endCollectionDrag"
                  @dragover="handleCollectionDragOver($event, collection.id)"
                  @dragleave="handleCollectionDragLeave($event, collection.id)"
                  @drop="handleCollectionDrop($event, collection.id)"
                  @keydown.alt.up.prevent="moveCollection(collection.id, index - 1)"
                  @keydown.alt.down.prevent="moveCollection(collection.id, index + 1)"
                  aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                >
                  <div v-if="collection.coverUrl" class="relative size-6 shrink-0">
                    <img :src="collection.coverUrl" class="size-full rounded object-cover" alt="" draggable="false" />
                    <Sparkles v-if="collection.smartRules" class="absolute -bottom-1 -right-1 rounded-full bg-base-100 text-base-content" :size="13" aria-hidden="true" />
                  </div>
                  <Sparkles v-else-if="collection.smartRules" :size="18" aria-hidden="true" />
                  <ListMusic v-else :size="18" aria-hidden="true" />
                  <span class="min-w-0 flex-1 truncate text-left">{{ collection.name }}</span>
                  <span class="text-xs tabular-nums opacity-60">{{ collection.itemCount }}</span>
                </button>
              </li>
            </template>
            <li class="mt-3">
              <button
                type="button" data-section-id="downloads" :aria-label="t('Downloads')" :title="t('Downloads')"
                :class="{ 'menu-active': activeSection === 'downloads' }"
                :aria-current="activeSection === 'downloads' ? 'page' : undefined"
                @click="selectSection('downloads')"
              >
                <Download :size="18" /><span>{{ t("Downloads") }}</span>
              </button>
            </li>

            <li v-if="enabledPlugins.length" class="menu-title mt-3">
              <span>{{ t("Enabled plugins") }}</span>
            </li>
            <li v-for="plugin in enabledPlugins" :key="plugin.id">
              <button
                type="button"
                :class="{
                  'menu-active': activeSection === 'plugin' && activePluginId === plugin.id,
                }"
                :aria-current="
                  activeSection === 'plugin' && activePluginId === plugin.id ? 'page' : undefined
                "
                :data-plugin-id="plugin.id"
                :aria-label="plugin.name"
                :title="`${plugin.name} (${plugin.id})`"
                @click="selectPlugin(plugin.id)"
              >
                <Plug :size="18" aria-hidden="true" />
                <span class="min-w-0 truncate">{{ plugin.name }}</span>
              </button>
            </li>
          </ul>

          <ul
            class="menu menu-md w-full shrink-0 gap-1 p-0 pt-4"
          >
            <li v-for="section in managementSections" :key="section.id">
              <button
                :data-section-id="section.id" :aria-label="t(section.label)" :title="t(section.label)"
                :class="{ 'menu-active': activeSection === section.id }"
                :aria-current="activeSection === section.id ? 'page' : undefined"
                @click="selectSection(section.id)"
              >
                <component :is="section.icon" :size="18" /><span>{{ t(section.label) }}</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                data-section-id="settings"
                :aria-label="t(settingsSection.label)"
                :class="{ 'menu-active': activeSection === settingsSection.id }"
                :aria-current="activeSection === settingsSection.id ? 'page' : undefined"
                :aria-keyshortcuts="appCommandAriaKeys('openSettings')"
                :title="shortcutTitle(t('Settings'), 'openSettings')"
                @click="selectSection(settingsSection.id)"
              >
                <Settings :size="18" aria-hidden="true" />
                <span>{{ t(settingsSection.label) }}</span>
              </button>
            </li>
          </ul>
        </nav>

      </aside>
    </div>

    <Teleport to="body">
      <div
        v-if="localMusicContextMenu || collectionContextMenu"
        class="fixed inset-0 z-50"
        aria-hidden="true"
        @pointerdown="closeSidebarContextMenus"
        @contextmenu.prevent="closeSidebarContextMenus"
      ></div>
      <ul
        v-if="localMusicContextMenu"
        class="menu menu-sm viewport-menu fixed z-[60] w-56 rounded border border-base-300 bg-base-100 p-2 shadow-xl"
        :style="{ left: `${localMusicContextMenu.x}px`, top: `${localMusicContextMenu.y}px` }"
        data-sidebar-context-menu
        :aria-label="t('Local Music actions')"
      >
        <li>
          <button type="button" @click="openCreateCollection()">
            <FolderPlus :size="16" aria-hidden="true" />
            {{ t("New Collection") }}
          </button>
        </li>
        <li>
          <button type="button" @click="collectionsExpanded = !collectionsExpanded; closeSidebarContextMenus()">
            <ChevronRight
              :class="{ 'rotate-90': collectionsExpanded }"
              :size="16"
              aria-hidden="true"
            />
            {{ collectionsExpanded ? t("Collapse Collections") : t("Expand Collections") }}
          </button>
        </li>
      </ul>

      <ul
        v-if="collectionContextMenu && collectionForContextMenu()"
        class="menu menu-sm viewport-menu fixed z-[60] w-56 rounded border border-base-300 bg-base-100 p-2 shadow-xl"
        :style="{ left: `${collectionContextMenu.x}px`, top: `${collectionContextMenu.y}px` }"
        data-sidebar-context-menu
        :aria-label="t('Collection actions')"
      >
        <li>
          <button type="button" @click="collectionCover = collectionForContextMenu(); closeSidebarContextMenus()">
            <ImagePlus :size="16" /> {{ t("Change collection cover") }}
          </button>
        </li>
        <li>
          <button type="button" @click="renameContextCollection">
            <Pencil :size="16" aria-hidden="true" />
            {{ t("Rename Collection") }}
          </button>
        </li>
        <li>
          <button class="text-error" type="button" @click="deleteContextCollection">
            <Trash2 :size="16" aria-hidden="true" />
            {{ t("Delete Collection") }}
          </button>
        </li>
      </ul>

      <dialog
        v-if="collectionNameDialog"
        open
        tabindex="0"
        class="modal"
        aria-labelledby="collection-name-dialog-title"
        @cancel.prevent="closeCollectionDialogs"
      >
        <form
          class="modal-box rounded"
          :class="creatingSmartCollection ? 'max-w-3xl' : 'max-w-md'"
          @submit.prevent="submitCollectionName"
        >
          <div class="flex items-start gap-3">
            <div class="min-w-0 flex-1">
              <h2 id="collection-name-dialog-title" class="text-base font-semibold">
                {{ collectionNameDialog.intent === "rename" ? t("Rename Collection") : t("New Collection") }}
              </h2>
              <p
                v-if="collectionNameDialog.intent === 'create' && collectionNameDialog.seed.kind !== 'empty'"
                class="mt-1 text-sm text-muted"
              >
                {{ collectionSeedCount(collectionNameDialog.seed) === null
                  ? t("Add the selected tracks")
                  : t(
                      collectionSeedCount(collectionNameDialog.seed) === 1
                        ? "{count} selected track"
                        : "{count} selected tracks",
                      { count: collectionSeedCount(collectionNameDialog.seed) ?? 0 },
                    ) }}
              </p>
            </div>
            <button
              class="btn btn-square btn-ghost btn-sm"
              type="button"
              :disabled="collectionActionBusy"
              :aria-label="t('Close Collection dialog')"
              @click="closeCollectionDialogs"
            >
              <X :size="17" aria-hidden="true" />
            </button>
          </div>

          <div v-if="collectionActionError" class="alert alert-error mt-4 py-2 text-sm" role="alert">
            <AlertCircle :size="16" aria-hidden="true" />
            <span>{{ collectionActionError }}</span>
          </div>

          <label class="mt-5 block">
            <span class="mb-1.5 block text-sm font-medium">{{ t("Name") }}</span>
            <input
              ref="collectionNameInput"
              v-model="collectionName"
              class="input input-sm w-full"
              type="text"
              maxlength="80"
              autocomplete="off"
              :placeholder="t('Collection name')"
              :aria-label="t('Collection name')"
            />
          </label>

          <div
            v-if="collectionNameDialog.intent === 'create' && collectionNameDialog.seed.kind === 'empty'"
            class="mt-4"
          >
            <div class="join grid w-full grid-cols-2" :aria-label="t('Collection type')">
              <button
                class="btn btn-sm join-item"
                :class="collectionMode === 'manual' ? 'btn-neutral' : 'btn-ghost'"
                type="button"
                :aria-pressed="collectionMode === 'manual'"
                @click="collectionMode = 'manual'"
              >
                <ListMusic :size="16" aria-hidden="true" />
                {{ t("Regular Collection") }}
              </button>
              <button
                class="btn btn-sm join-item"
                :class="collectionMode === 'smart' ? 'btn-neutral' : 'btn-ghost'"
                type="button"
                :aria-pressed="collectionMode === 'smart'"
                @click="collectionMode = 'smart'"
              >
                <Sparkles :size="16" aria-hidden="true" />
                {{ t("Smart Collection") }}
              </button>
            </div>
          </div>

          <div v-if="creatingSmartCollection" class="mt-5 border-t border-base-300 pt-4">
            <h3 class="mb-2 text-sm font-medium">{{ t("Match all of the following rules") }}</h3>

            <div class="space-y-2">
              <div
                v-for="(rule, index) in smartCollectionRules"
                :key="index"
                class="flex items-start gap-2"
              >
                <div class="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_1fr_1.2fr]">
                  <select
                    v-model="rule.field"
                    class="select select-sm w-full"
                    :aria-label="t('Rule {index} field', { index: index + 1 })"
                    @change="updateSmartCollectionRuleField(rule)"
                  >
                    <option
                      v-for="field in SMART_COLLECTION_FIELD_OPTIONS"
                      :key="field.value"
                      :value="field.value"
                    >
                      {{ t(field.label) }}
                    </option>
                  </select>

                  <select
                    v-model="rule.operator"
                    class="select select-sm w-full"
                    :aria-label="t('Rule {index} operator', { index: index + 1 })"
                  >
                    <option
                      v-for="operator in smartCollectionOperators(rule.field)"
                      :key="operator"
                      :value="operator"
                    >
                      {{ t(SMART_COLLECTION_OPERATOR_LABELS[operator]) }}
                    </option>
                  </select>

                  <input
                    v-model="rule.value"
                    class="input input-sm w-full"
                    :type="isNumericSmartCollectionField(rule.field) ? 'number' : 'text'"
                    :step="isNumericSmartCollectionField(rule.field) ? 1 : undefined"
                    :min="rule.field === 'rating' ? 0 : undefined"
                    :max="rule.field === 'rating' ? 5 : undefined"
                    maxlength="512"
                    autocomplete="off"
                    :placeholder="smartCollectionValuePlaceholder(rule)"
                    :aria-label="t('Rule {index} value', { index: index + 1 })"
                  />
                </div>
                <button
                  class="btn btn-square btn-ghost btn-sm shrink-0"
                  type="button"
                  :disabled="smartCollectionRules.length === 1"
                  :aria-label="t('Remove rule {index}', { index: index + 1 })"
                  :title="t('Remove rule')"
                  @click="removeSmartCollectionRule(index)"
                >
                  <Trash2 :size="16" aria-hidden="true" />
                </button>
              </div>
            </div>

            <button
              class="btn btn-ghost btn-sm mt-3"
              type="button"
              @click="addSmartCollectionRule"
            >
              <Plus :size="16" aria-hidden="true" />
              {{ t("Add rule") }}
            </button>
          </div>

          <div class="modal-action">
            <button
              class="btn btn-ghost btn-sm"
              type="button"
              :disabled="collectionActionBusy"
              @click="closeCollectionDialogs"
            >
              {{ t("Cancel") }}
            </button>
            <button
              class="btn btn-neutral btn-sm"
              type="submit"
              :disabled="!canSubmitCollectionName || collectionActionBusy"
            >
              <RefreshCw
                v-if="collectionActionBusy"
                class="animate-spin"
                :size="16"
                aria-hidden="true"
              />
              <Sparkles v-else-if="creatingSmartCollection" :size="16" aria-hidden="true" />
              <FolderPlus v-else :size="16" aria-hidden="true" />
              {{ collectionNameDialog.intent === "rename" ? t("Save") : t("Create") }}
            </button>
          </div>
        </form>
        <form method="dialog" class="modal-backdrop" @submit.prevent="closeCollectionDialogs">
          <button type="submit" :disabled="collectionActionBusy">{{ t("Close") }}</button>
        </form>
      </dialog>

      <dialog
        v-if="collectionPickerSeed && collectionPickerSeed.kind !== 'empty'"
        open
        tabindex="0"
        class="modal"
        aria-labelledby="collection-picker-title"
        @cancel.prevent="closeCollectionDialogs"
      >
        <form class="modal-box max-w-lg rounded" @submit.prevent="confirmCollectionAdd">
          <div class="flex items-start gap-3">
            <div class="min-w-0 flex-1">
              <h2 id="collection-picker-title" class="text-base font-semibold">{{ t("Add to Collection") }}</h2>
              <p class="mt-1 text-sm text-muted">
                {{ collectionSeedCount(collectionPickerSeed) === null
                  ? t("Selected Local Music tracks")
                  : t(
                      collectionSeedCount(collectionPickerSeed) === 1
                        ? "{count} selected track"
                        : "{count} selected tracks",
                      { count: collectionSeedCount(collectionPickerSeed) ?? 0 },
                    ) }}
              </p>
            </div>
            <button
              class="btn btn-square btn-ghost btn-sm"
              type="button"
              :disabled="collectionActionBusy"
              :aria-label="t('Close Collection picker')"
              @click="closeCollectionDialogs"
            >
              <X :size="17" aria-hidden="true" />
            </button>
          </div>

          <div v-if="collectionActionError" class="alert alert-error mt-4 py-2 text-sm" role="alert">
            <AlertCircle :size="16" aria-hidden="true" />
            <span>{{ collectionActionError }}</span>
          </div>

          <ul class="menu mt-4 max-h-72 w-full overflow-y-auto rounded border border-base-300 p-1">
          <li v-for="collection in collectionPickerOptions()" :key="collection.id">
              <button
                type="button"
                :class="{ 'menu-active': selectedCollectionId === collection.id }"
                :aria-pressed="selectedCollectionId === collection.id"
                @click="selectedCollectionId = collection.id"
              >
                <ListMusic :size="17" aria-hidden="true" />
                <span class="min-w-0 flex-1 truncate text-left">{{ collection.name }}</span>
                <span class="badge badge-ghost badge-sm shrink-0">{{ collection.itemCount }}</span>
              </button>
            </li>
          </ul>

          <div class="modal-action justify-between">
            <button
              class="btn btn-ghost btn-sm"
              type="button"
              :disabled="collectionActionBusy"
              @click="createCollectionFromPicker"
            >
              <Plus :size="16" aria-hidden="true" />
              {{ t("New Collection") }}
            </button>
            <div class="flex gap-2">
              <button
                class="btn btn-ghost btn-sm"
                type="button"
                :disabled="collectionActionBusy"
                @click="closeCollectionDialogs"
              >
                {{ t("Cancel") }}
              </button>
              <button
                class="btn btn-neutral btn-sm"
                type="submit"
                :disabled="!selectedCollectionId || collectionActionBusy"
              >
                <RefreshCw
                  v-if="collectionActionBusy"
                  class="animate-spin"
                  :size="16"
                  aria-hidden="true"
                />
                <ListPlus v-else :size="16" aria-hidden="true" />
                {{ t("Add") }}
              </button>
            </div>
          </div>
        </form>
        <form method="dialog" class="modal-backdrop" @submit.prevent="closeCollectionDialogs">
          <button type="submit" :disabled="collectionActionBusy">{{ t("Close") }}</button>
        </form>
      </dialog>

      <dialog
        v-if="collectionDeleteTarget"
        open
        tabindex="0"
        class="modal"
        aria-labelledby="delete-collection-title"
        @cancel.prevent="closeCollectionDialogs"
      >
        <form class="modal-box max-w-md rounded" @submit.prevent="confirmCollectionDelete">
          <h2 id="delete-collection-title" class="text-base font-semibold">{{ t("Delete Collection?") }}</h2>
          <p class="mt-3 text-sm leading-6 text-muted">
            {{ t(
              collectionDeleteTarget.itemCount === 1
                ? "{name} and its {count} saved track will be removed. Music files are not deleted."
                : "{name} and its {count} saved tracks will be removed. Music files are not deleted.",
              { name: collectionDeleteTarget.name, count: collectionDeleteTarget.itemCount },
            ) }}
          </p>
          <div v-if="collectionActionError" class="alert alert-error mt-4 py-2 text-sm" role="alert">
            <AlertCircle :size="16" aria-hidden="true" />
            <span>{{ collectionActionError }}</span>
          </div>
          <div class="modal-action">
            <button
              class="btn btn-ghost btn-sm"
              type="button"
              :disabled="collectionActionBusy"
              @click="closeCollectionDialogs"
            >
              {{ t("Cancel") }}
            </button>
            <button class="btn btn-error btn-sm" type="submit" :disabled="collectionActionBusy">
              <RefreshCw
                v-if="collectionActionBusy"
                class="animate-spin"
                :size="16"
                aria-hidden="true"
              />
              <Trash2 v-else :size="16" aria-hidden="true" />
              {{ t("Delete") }}
            </button>
          </div>
        </form>
        <form method="dialog" class="modal-backdrop" @submit.prevent="closeCollectionDialogs">
          <button type="submit" :disabled="collectionActionBusy">{{ t("Close") }}</button>
        </form>
      </dialog>

      <div v-if="collectionNotice" class="toast toast-end toast-bottom z-[70] mb-20" role="status">
        <div class="alert alert-success py-2 text-sm shadow-lg">
          <Check :size="16" aria-hidden="true" />
          <span>{{ collectionNotice }}</span>
          <button v-if="undoCollectionId" class="btn btn-sm" @click="undoCollectionRemoval">{{ t("Undo") }}</button>
        </div>
      </div>
    </Teleport>
  </div>
</template>
