import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import PlaybackTimeline from "./PlaybackTimeline.vue";

it("previews a drag without seeking until release and tracks separate buffered ranges", async () => {
  const audio = document.createElement("audio");
  const wrapper = mount(PlaybackTimeline, {
    props: { audio, duration: 100, position: 10 },
  });
  Object.defineProperty(audio, "buffered", {
    value: { length: 2, start: (i: number) => [0, 60][i], end: (i: number) => [30, 80][i] },
  });
  audio.dispatchEvent(new Event("progress"));
  const input = wrapper.get("input");
  input.element.value = "75";
  await input.trigger("input");
  await wrapper.setProps({ position: 11 });
  expect(input.element.value).toBe("75");
  expect(wrapper.text()).toContain("1:15");
  expect(wrapper.findAll("[aria-hidden=true] > span").slice(0, 2).map((span) => span.attributes("style")))
    .toEqual(["left: 0%; width: 30%;", "left: 60%; width: 20%;"]);
  expect(wrapper.emitted("seek")).toBeUndefined();
  await input.trigger("change");
  expect(wrapper.emitted("seek")).toEqual([[75]]);
  wrapper.unmount();
});
