import { describe, expect, it } from "@jest/globals";
import {
  APP_SETTINGS_STORAGE_KEY,
  createDefaultAppSettings,
  normalizeAppSettings,
  readAppSettings,
  writeAppSettings,
} from "../app-settings";

function createStorage(initial?: string) {
  let value = initial ?? null;
  return {
    getItem: jest.fn(() => value),
    setItem: jest.fn((_key: string, nextValue: string) => {
      value = nextValue;
    }),
  };
}

describe("app settings", () => {
  it("uses accessible defaults when nothing has been saved", () => {
    const settings = readAppSettings(createStorage());

    expect(settings.sound).toBe(true);
    expect(settings.showHints).toBe(true);
  });

  it("merges partial stored settings with current defaults", () => {
    const settings = normalizeAppSettings({ sound: false });

    expect(settings).toEqual({
      ...createDefaultAppSettings(),
      sound: false,
    });
  });

  it("ignores invalid values and malformed storage", () => {
    expect(normalizeAppSettings({ sound: "yes", showHints: null })).toEqual(
      createDefaultAppSettings()
    );
    expect(readAppSettings(createStorage("{not-json"))).toEqual(createDefaultAppSettings());
  });

  it("keeps mute in tab memory until storage becomes writable again", () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "window");
    const storage = createStorage(JSON.stringify({ sound: true }));
    const settings = { ...createDefaultAppSettings(), sound: false };
    try {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: { localStorage: storage },
      });
      storage.setItem.mockImplementationOnce(() => {
        throw new Error("quota");
      });
      expect(writeAppSettings(settings)).toBe(false);
      expect(readAppSettings().sound).toBe(false);
      expect(readAppSettings(storage).sound).toBe(true);
      expect(writeAppSettings(createDefaultAppSettings())).toBe(true);
      expect(readAppSettings().sound).toBe(true);
    } finally {
      if (original) Object.defineProperty(globalThis, "window", original);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });

  it("writes the normalized settings payload under the stable storage key", () => {
    const storage = createStorage();
    const settings = { ...createDefaultAppSettings(), sound: false };

    writeAppSettings(settings, storage);

    expect(storage.setItem).toHaveBeenCalledWith(
      APP_SETTINGS_STORAGE_KEY,
      JSON.stringify(settings)
    );
  });
});
