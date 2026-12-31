import { PUZZLE_TYPE_REGISTRY } from "@/ai/config/puzzle-types";
import { getPuzzleDisplayFieldName, getPuzzleTypeName } from "../puzzleUtils";

it("keeps public puzzle labels in sync without bundling the AI registry in the browser", () => {
  for (const [id, entry] of Object.entries(PUZZLE_TYPE_REGISTRY)) {
    expect(getPuzzleTypeName(id)).toBe(entry.name);
    expect(getPuzzleDisplayFieldName(id)).toBe(id === "rebus" ? "rebusPuzzle" : "puzzle");
  }
  expect(getPuzzleTypeName("future-game")).toBe("future-game");
  expect(getPuzzleTypeName("constructor")).toBe("constructor");
});
