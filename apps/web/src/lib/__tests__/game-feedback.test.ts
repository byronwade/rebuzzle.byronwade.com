import { normalizeAppSettings, readAppSettings } from "../app-settings";
import { haptics } from "../haptics";
import { decodeAudioData } from "../sound-engine";

const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalAudio = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
afterEach(() => {
  for (const [key, descriptor] of [
    ["navigator", originalNavigator],
    ["window", originalWindow],
    ["AudioContext", originalAudio],
  ] as const) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  }
});
it("keeps old preferences and lets vibration be disabled independently", () => {
  const vibrate = jest.fn(() => true);
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { vibrate } });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: { getItem: () => JSON.stringify({ sound: true, haptics: false }) } },
  });
  expect(normalizeAppSettings({ sound: false }).haptics).toBe(true);
  expect(haptics.hint()).toBe(false);
  expect(haptics.celebration()).toBe(false);
  expect(vibrate).not.toHaveBeenCalled();
  expect(haptics.cancel()).toBe(true);
});
it("still works when the browser blocks the storage property", () => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      get localStorage() {
        throw new Error("denied");
      },
    },
  });
  expect(readAppSettings().showHints).toBe(true);
});
it("coalesces simultaneous decodes and retries after a transient failure", async () => {
  const decode = jest.fn().mockRejectedValueOnce(new Error("unavailable")).mockResolvedValue({});
  Object.defineProperty(globalThis, "AudioContext", {
    configurable: true,
    value: class {
      decodeAudioData = decode;
    },
  });
  const cue = "data:audio/mpeg;base64,AA==";
  await expect(decodeAudioData(cue)).rejects.toThrow("unavailable");
  await Promise.all([decodeAudioData(cue), decodeAudioData(cue)]);
  expect(decode).toHaveBeenCalledTimes(2);
});
