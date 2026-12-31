import { revalidateDailyPuzzle } from "@/lib/cache/revalidate-daily-puzzle";
import type { PublicGameData } from "../actions/gameActions";
import { cachedActiveBoard } from "../active-board-cache";
import { revalidateTag } from "../cache";
import { requestScope } from "../request-scope";

const day = "2026-12-30";
const fixture = (id = "clue", date = day) =>
  ({
    id,
    puzzle: "A + B",
    puzzleType: "rebus",
    difficulty: 5,
    metadata: { publishedAt: date },
    hints: ["Think of letters."],
    explanation: "",
    isCompleted: false,
    leaderboard: [],
    blogPost: null,
  }) as PublicGameData;

const edge = new Map<string, Response>();
const match = jest.fn(async (key: string) => edge.get(key)?.clone());
const put = jest.fn(async (key: string, value: Response) => {
  edge.set(key, value);
});
const remove = jest.fn(async (key: string) => edge.delete(key));
const originalCache = Object.getOwnPropertyDescriptor(globalThis, "caches");
const load = jest.fn(async (): Promise<PublicGameData | null> => fixture());

async function request<T>(action: () => T) {
  const pending: Promise<unknown>[] = [];
  const result = await requestScope.run({ pending }, action);
  await Promise.all(pending);
  return result;
}

beforeEach(() => {
  jest.clearAllMocks();
  edge.clear();
  revalidateTag("daily-puzzle");
  Object.defineProperty(globalThis, "caches", {
    configurable: true,
    value: { open: async () => ({ match, put, delete: remove }) },
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  revalidateTag("daily-puzzle");
  if (originalCache) Object.defineProperty(globalThis, "caches", originalCache);
  else Reflect.deleteProperty(globalThis, "caches");
});

test("a fresh isolate reuses just the public board with the original expiry", async () => {
  let now = Date.now();
  jest.spyOn(Date, "now").mockImplementation(() => now);
  const read = () => request(() => cachedActiveBoard(day, load));
  const first = await read();
  expect(put).toHaveBeenCalledTimes(1);
  expect(put.mock.calls[0][1].headers.get("Cache-Control")).toBe("public, max-age=30");
  first!.puzzle = "mutated";
  expect(await read()).toEqual(fixture());
  expect(match).toHaveBeenCalledTimes(1);
  revalidateTag("daily-puzzle");
  now += 29_000;
  expect(await read()).toEqual(fixture());
  expect(load).toHaveBeenCalledTimes(1);
  expect(match).toHaveBeenCalledTimes(2);
  now += 1_001;
  load.mockResolvedValueOnce(fixture("updated"));
  expect(await read()).toEqual(fixture("updated"));
  expect(load).toHaveBeenCalledTimes(2);
});

test("a day changes independently and re-publication purges both layers", async () => {
  await request(() => cachedActiveBoard(day, load));
  const next = "2026-12-31";
  load.mockResolvedValueOnce(fixture("tomorrow", next));
  expect(await request(() => cachedActiveBoard(next, load))).toEqual(fixture("tomorrow", next));
  expect(edge.size).toBe(2);
  await request(() => revalidateDailyPuzzle(day));
  expect(edge.size).toBe(1);
  load.mockResolvedValueOnce(fixture("republished"));
  expect(await request(() => cachedActiveBoard(day, load))).toEqual(fixture("republished"));
});

test("misses, solutions and private player data never become cache entries", async () => {
  for (const invalid of [
    null,
    { ...fixture(), answer: "secret" },
    { ...fixture(), metadata: { publishedAt: day, keyword: "secret" } },
    { ...fixture(), isCompleted: true },
    { ...fixture(), leaderboard: [{ id: "player" }] },
    fixture("wrong-day", "2025-01-01"),
  ]) {
    load.mockResolvedValueOnce(invalid as PublicGameData | null);
    expect(await request(() => cachedActiveBoard(day, load))).toBeNull();
  }
  expect(put).not.toHaveBeenCalled();
  expect(await request(() => cachedActiveBoard(day, load))).toEqual(fixture());
});

test("a bad edge response, outage or failed write cannot block play", async () => {
  for (const response of [
    new Response("bad JSON"),
    Response.json({ board: { ...fixture(), answer: "exposed" }, expires: Date.now() + 20_000 }),
  ]) {
    revalidateTag("daily-puzzle");
    match.mockResolvedValueOnce(response);
    expect(await request(() => cachedActiveBoard(day, load))).toEqual(fixture());
  }
  revalidateTag("daily-puzzle");
  match.mockRejectedValueOnce(new Error("cache unavailable"));
  put.mockRejectedValueOnce(new Error("write unavailable"));
  expect(await request(() => cachedActiveBoard(day, load))).toEqual(fixture());
  expect(load).toHaveBeenCalledTimes(3);
});

test("outside a Worker request, data stays with the caller", async () => {
  expect(await cachedActiveBoard(day, load)).toEqual(fixture());
  expect(match).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});
