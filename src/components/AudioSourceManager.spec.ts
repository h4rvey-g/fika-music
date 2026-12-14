import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AudioSourceManager from "./AudioSourceManager.vue";
import type { AudioSourceRecord } from "../lib/audio-source-api";
import { createAudioSourceRecord } from "../test/fixtures";

const apiMocks = vi.hoisted(() => ({
  checkAudioSourceAvailability: vi.fn(),
  clearAudioSourceDiagnostics: vi.fn(),
  importAudioSource: vi.fn(),
  importAudioSourcesFromRelease: vi.fn(),
  importAudioSourceUrl: vi.fn(),
  listAudioSources: vi.fn(),
  listReleaseAudioSources: vi.fn(),
  refreshAudioSources: vi.fn(),
  removeAudioSource: vi.fn(),
  selectAudioSourceFile: vi.fn(),
  setAudioSourceCapabilities: vi.fn(),
  setAudioSourceEnabled: vi.fn(),
}));

vi.mock("../lib/audio-source-api", () => apiMocks);

function managerAudioSourceRecord(
  overrides: Partial<AudioSourceRecord> = {},
): AudioSourceRecord {
  return createAudioSourceRecord({
    description: "Audio source manager fixture",
    author: "Fika Tests",
    state: "needs-review",
    enabled: false,
    permissionsReviewed: false,
    grantedCapabilities: [],
    canEnable: false,
    ...overrides,
  });
}

describe("AudioSourceManager", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    apiMocks.listAudioSources.mockResolvedValue([managerAudioSourceRecord()]);
  });

  it("loads standalone audio source records", async () => {
    const wrapper = mount(AudioSourceManager);
    await flushPromises();

    expect(apiMocks.listAudioSources).toHaveBeenCalledOnce();
    expect(wrapper.text()).toContain("Imported Source");
    expect(wrapper.text()).toContain("Review required");
    expect(wrapper.emitted("sourcesChanged")?.[0]).toEqual([[managerAudioSourceRecord()]]);
    wrapper.unmount();
  });

  it("lists the GitHub release by folder and imports only the checked sources", async () => {
    const entry = (folder: string, fileName: string, extra = {}) => ({
      entry: `V1/${folder}/${fileName}`,
      folder,
      fileName,
      audioSourceId: fileName,
      name: `Name ${fileName}`,
      version: "v1.0",
      error: null,
      ...extra,
    });
    apiMocks.listReleaseAudioSources.mockResolvedValue({
      release: "V1",
      archiveUrl: "https://github.com/guoyue2010/lxmusic-/releases/download/V1/V1.zip",
      entries: [
        entry("优质", "a.js"),
        entry("优质", "b.js"),
        entry("一般", "c.js"),
        entry("一般", "bad.js", { audioSourceId: null, name: null, error: "not an LX source" }),
      ],
    });
    const imported = managerAudioSourceRecord({ id: "a.js", name: "Name a.js" });
    apiMocks.importAudioSourcesFromRelease.mockResolvedValue({
      imported: [imported],
      failed: ["c.js: broken"],
    });
    apiMocks.listAudioSources
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([imported]);
    const wrapper = mount(AudioSourceManager);
    await flushPromises();

    await wrapper
      .findAll("button")
      .find((button) => button.text().includes("Import from GitHub"))
      ?.trigger("click");
    await flushPromises();

    const headings = wrapper.findAll("fieldset legend").map((legend) => legend.text());
    expect(headings).toEqual(["优质 2", "一般 2"]);
    expect(wrapper.text()).toContain("not an LX source");
    expect(
      wrapper.get<HTMLInputElement>('input[aria-label="Select bad.js"]').element.disabled,
    ).toBe(true);
    const importButton = () =>
      wrapper.findAll("button").find((button) => button.text().includes("selected"))!;
    expect(importButton().attributes("disabled")).toBeDefined();

    await wrapper.get('input[aria-label="Select all in 优质"]').setValue(true);
    await wrapper.get('input[aria-label="Select Name a.js"]').setValue(false);
    await wrapper.get('input[aria-label="Select Name c.js"]').setValue(true);
    expect(importButton().text()).toContain("Import 2 selected");
    await importButton().trigger("click");
    await flushPromises();

    expect(apiMocks.importAudioSourcesFromRelease).toHaveBeenCalledWith(
      "https://github.com/guoyue2010/lxmusic-/releases/download/V1/V1.zip",
      ["V1/优质/b.js", "V1/一般/c.js"],
    );
    expect(wrapper.find("dialog").exists()).toBe(false);
    expect(wrapper.text()).toContain("Imported 1 audio source from release V1.");
    expect(wrapper.text()).toContain("1 scripts were skipped: c.js: broken");
    expect(wrapper.text()).toContain("Name a.js");
    wrapper.unmount();
  });

  it("imports a local source ready for direct enablement", async () => {
    const imported = managerAudioSourceRecord({
      id: "new-source",
      name: "New Source",
      state: "disabled",
      permissionsReviewed: true,
      grantedCapabilities: ["network:any"],
      canEnable: true,
    });
    const enabled = { ...imported, state: "enabled" as const, enabled: true };
    apiMocks.selectAudioSourceFile.mockResolvedValue("/downloads/source.js");
    apiMocks.importAudioSource.mockResolvedValue(imported);
    apiMocks.setAudioSourceEnabled.mockResolvedValue(enabled);
    const wrapper = mount(AudioSourceManager);
    await flushPromises();

    const importButton = wrapper
      .findAll("button")
      .find((button) => button.text().includes("Import file"));
    await importButton?.trigger("click");
    await flushPromises();

    expect(apiMocks.selectAudioSourceFile).toHaveBeenCalledOnce();
    expect(apiMocks.importAudioSource).toHaveBeenCalledWith("/downloads/source.js");
    expect(wrapper.text()).toContain("New Source imported.");
    expect(wrapper.text()).not.toContain("Review its permissions before enabling it");
    expect(wrapper.find('input[aria-label="Grant Any network host"]').exists()).toBe(false);
    const changes = wrapper.emitted("sourcesChanged") ?? [];
    expect(changes[changes.length - 1]).toEqual([[managerAudioSourceRecord(), imported]]);

    await wrapper.get<HTMLInputElement>('input[aria-label="Enable New Source"]').setValue(true);
    await flushPromises();
    expect(apiMocks.setAudioSourceCapabilities).not.toHaveBeenCalled();
    expect(apiMocks.setAudioSourceEnabled).toHaveBeenCalledWith("new-source", true);
    wrapper.unmount();
  });

  it("removes an imported audio source after confirmation", async () => {
    apiMocks.removeAudioSource.mockResolvedValue([]);
    const wrapper = mount(AudioSourceManager);
    await flushPromises();

    await wrapper.get('button[aria-label="Remove Imported Source"]').trigger("click");
    expect(apiMocks.removeAudioSource).not.toHaveBeenCalled();
    expect(wrapper.get('[role="alertdialog"]').text()).toContain(
      "Remove Imported Source?",
    );

    await wrapper.get('button[aria-label="Confirm remove Imported Source"]').trigger("click");
    await flushPromises();

    expect(apiMocks.removeAudioSource).toHaveBeenCalledWith("imported-source");
    expect(wrapper.text()).not.toContain("Audio source manager fixture");
    expect(wrapper.text()).toContain("Imported Source removed.");
    wrapper.unmount();
  });

  it("keeps an audio source when removal is cancelled", async () => {
    const wrapper = mount(AudioSourceManager);
    await flushPromises();

    await wrapper.get('button[aria-label="Remove Imported Source"]').trigger("click");
    await wrapper.get('[role="alertdialog"] button[type="button"]').trigger("click");

    expect(apiMocks.removeAudioSource).not.toHaveBeenCalled();
    expect(wrapper.find('[role="alertdialog"]').exists()).toBe(false);
    expect(wrapper.text()).toContain("Audio source manager fixture");
    wrapper.unmount();
  });

  it("checks an individual catalog source and renders its availability", async () => {
    apiMocks.checkAudioSourceAvailability.mockResolvedValue([
      {
        audioSourceId: "imported-source",
        sourceId: "wy",
        sourceName: "NetEase",
        quality: "128k",
        available: true,
        latencyMs: 42,
        message: null,
      },
    ]);
    const wrapper = mount(AudioSourceManager);
    await flushPromises();

    await wrapper.get('button[aria-label="Inspect Imported Source"]').trigger("click");
    await wrapper.get('button[aria-label="Check NetEase"]').trigger("click");
    await flushPromises();

    expect(apiMocks.checkAudioSourceAvailability).toHaveBeenCalledWith(
      "imported-source",
      "wy",
    );
    expect(wrapper.text()).toContain("Available");
    expect(wrapper.text()).toContain("42 ms");
    wrapper.unmount();
  });

  it("checks every catalog source with one action and keeps failures visible", async () => {
    const source = createAudioSourceRecord().sources[0];
    apiMocks.listAudioSources.mockResolvedValue([
      managerAudioSourceRecord({
        sources: [source, { ...source, id: "kg", name: "Kugou" }],
      }),
    ]);
    apiMocks.checkAudioSourceAvailability.mockResolvedValue([
      {
        audioSourceId: "imported-source",
        sourceId: "wy",
        sourceName: "NetEase",
        quality: "128k",
        available: true,
        latencyMs: 42,
        message: null,
      },
      {
        audioSourceId: "imported-source",
        sourceId: "kg",
        sourceName: "Kugou",
        quality: "128k",
        available: false,
        latencyMs: 1000,
        message: "request timed out",
      },
    ]);
    const wrapper = mount(AudioSourceManager);
    await flushPromises();

    await wrapper.get('button[aria-label="Inspect Imported Source"]').trigger("click");
    const checkAll = wrapper
      .findAll("button")
      .find((button) => button.text().includes("Check all"));
    await checkAll?.trigger("click");
    await flushPromises();

    expect(apiMocks.checkAudioSourceAvailability).toHaveBeenCalledWith(
      "imported-source",
      undefined,
    );
    expect(wrapper.text()).toContain("Available");
    expect(wrapper.text()).toContain("Unavailable");
    expect(wrapper.text()).toContain("request timed out");
    wrapper.unmount();
  });

  it("renders local music as not checked without a synthetic latency", async () => {
    const localSource = {
      ...createAudioSourceRecord().sources[0],
      id: "local",
      name: "Local Music",
    };
    apiMocks.listAudioSources.mockResolvedValue([
      managerAudioSourceRecord({ sources: [localSource] }),
    ]);
    apiMocks.checkAudioSourceAvailability.mockResolvedValue([
      {
        audioSourceId: "imported-source",
        sourceId: "local",
        sourceName: "Local Music",
        quality: "128k",
        available: null,
        latencyMs: 0,
        message:
          "Local Music requires track metadata and cannot be checked with a synthetic track.",
      },
    ]);
    const wrapper = mount(AudioSourceManager);
    await flushPromises();

    await wrapper.get('button[aria-label="Inspect Imported Source"]').trigger("click");
    await wrapper.get('button[aria-label="Check Local Music"]').trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("Not checked");
    expect(wrapper.text()).not.toContain("0 ms");
    wrapper.unmount();
  });

  it("reviews permissions before enabling a source", async () => {
    const selected = managerAudioSourceRecord({
      grantedCapabilities: ["network:any"],
    });
    const reviewed = managerAudioSourceRecord({
      state: "disabled",
      permissionsReviewed: true,
      grantedCapabilities: ["network:any"],
      canEnable: true,
    });
    const enabled = managerAudioSourceRecord({
      state: "enabled",
      enabled: true,
      permissionsReviewed: true,
      grantedCapabilities: ["network:any"],
      canEnable: true,
    });
    apiMocks.setAudioSourceCapabilities
      .mockResolvedValueOnce(selected)
      .mockResolvedValueOnce(reviewed);
    apiMocks.setAudioSourceEnabled.mockResolvedValue(enabled);
    const wrapper = mount(AudioSourceManager);
    await flushPromises();

    await wrapper.get('button[aria-label="Inspect Imported Source"]').trigger("click");
    const grant = wrapper.get<HTMLInputElement>('input[aria-label="Grant Any network host"]');
    await grant.setValue(true);
    await flushPromises();
    expect(apiMocks.setAudioSourceCapabilities).toHaveBeenCalledWith(
      "imported-source",
      ["network:any"],
      false,
    );

    const confirm = wrapper
      .findAll("button")
      .find((button) => button.text().includes("Confirm review"));
    await confirm?.trigger("click");
    await flushPromises();
    expect(apiMocks.setAudioSourceCapabilities).toHaveBeenLastCalledWith(
      "imported-source",
      ["network:any"],
      true,
    );

    await wrapper.get<HTMLInputElement>('input[aria-label="Enable Imported Source"]').setValue(true);
    await flushPromises();
    expect(apiMocks.setAudioSourceEnabled).toHaveBeenCalledWith("imported-source", true);
    wrapper.unmount();
  });
});
