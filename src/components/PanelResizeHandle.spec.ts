import { mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import PanelResizeHandle from "./PanelResizeHandle.vue";

it("blocks native selection only for a captured resize and keeps keyboard resizing", async () => {
  const wrapper = mount(PanelResizeHandle, {
    props: { label: "Resize navigation", modelValue: 240, min: 192, max: 360 },
  });
  const handle = wrapper.get<HTMLElement>('[role="separator"]');
  handle.element.setPointerCapture = vi.fn();
  handle.element.hasPointerCapture = vi.fn(() => true);

  const down = new PointerEvent("pointerdown", {
    button: 0, pointerId: 1, clientX: 240, isPrimary: true, cancelable: true,
  });
  expect(handle.element.dispatchEvent(down)).toBe(false);
  await wrapper.vm.$nextTick();
  expect(handle.attributes("data-resizing-panel")).toBe("");
  handle.element.dispatchEvent(new PointerEvent("pointermove", { pointerId: 1, clientX: 285 }));
  await wrapper.vm.$nextTick();
  expect(wrapper.emitted("update:modelValue")).toEqual([[285]]);

  await handle.trigger("lostpointercapture", { pointerId: 1 });
  expect(handle.attributes("data-resizing-panel")).toBeUndefined();
  await handle.trigger("keydown", { key: "ArrowRight" });
  expect(wrapper.emitted("update:modelValue")).toEqual([[285], [297]]);
  wrapper.unmount();
});
