import {
  getLastPlayDay,
  getPlayDayCount,
  isComebackVisit,
  recordPlayDay,
  shouldPromptGuestSave,
} from "../play-days";

describe("play-days", () => {
  const store = new Map<string, string>();

  beforeAll(() => {
    Object.defineProperty(globalThis, "window", {
      value: globalThis,
      configurable: true,
    });
    Object.defineProperty(globalThis, "localStorage", {
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
        clear: () => {
          store.clear();
        },
      },
      configurable: true,
    });
  });

  beforeEach(() => {
    store.clear();
  });

  it("records distinct days and gates guest save on day 2", () => {
    expect(getPlayDayCount()).toBe(0);
    expect(shouldPromptGuestSave()).toBe(false);

    expect(recordPlayDay("2026-08-01")).toBe(1);
    expect(shouldPromptGuestSave()).toBe(false);

    expect(recordPlayDay("2026-08-01")).toBe(1);
    expect(recordPlayDay("2026-08-02")).toBe(2);
    expect(shouldPromptGuestSave()).toBe(true);
  });

  it("goes by the player's own calendar", () => {
    try {
      // Nine in the evening, when it is already tomorrow in UTC for players in America.
      jest.useFakeTimers({ now: new Date(2026, 7, 3, 21) });
      expect(isComebackVisit()).toBe(false);
      recordPlayDay();
      expect(getLastPlayDay()).toBe("2026-08-03");

      jest.setSystemTime(new Date(2026, 7, 4, 21));
      expect(isComebackVisit()).toBe(false);
      jest.setSystemTime(new Date(2026, 7, 5, 9));
      expect(isComebackVisit()).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });
});
