import { createHash } from "node:crypto";
import sharp from "sharp";
import * as compiler from "../canonical-board";
import { validateCanonicalBoard } from "../canonical-contract";
import {
  type CanonicalBoard,
  canonicalBoardForProfile,
  readCanonicalPng,
} from "../canonical-image";
import type { PuzzleVisual } from "../composition";
import { renderPuzzleVisualProfiles } from "../render-board";

const visual: PuzzleVisual = {
  styleId: "ink-pictogram-v1",
  mode: "composed",
  layout: "free",
  unicodeFallback: "UP",
  caption: "Look above",
  layers: [{ kind: "text", content: "UP", emphasis: "normal", x: 45, y: 40 }],
};
test("compiles independently of supplied artifacts and freezes all profile geometry", async () => {
  const board = await compiler.compileCanonicalBoard(visual);
  expect(
    await compiler.compileCanonicalBoard({
      ...visual,
      canonicalBoard: { ...board, sha256: "0".repeat(64) },
    })
  ).toEqual(board);
  const profiles = await renderPuzzleVisualProfiles({ ...visual, canonicalBoard: board });
  for (const profile of profiles) {
    const bytes = await validateCanonicalBoard(canonicalBoardForProfile(board, profile.profileId));
    // Compare pixels independently of the PNG encoder's compression format.
    const expected = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const actual = await sharp(profile.pixels)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(actual.info).toMatchObject({
      width: expected.info.width,
      height: expected.info.height,
      channels: expected.info.channels,
    });
    // Native byte equality avoids making Jest visit millions of Buffer properties.
    expect(actual.data.equals(expected.data)).toBe(true);
  }
  expect(Object.keys(board.profileVariants ?? {})).toEqual([
    "compact-320",
    "mobile-375",
    "mobile-375-medium",
  ]);
  expect(
    (await compiler.compileCanonicalBoard({ ...visual, caption: "Different" })).sha256
  ).not.toBe(board.sha256);
}, 30_000);
test("fails closed for remote images, missing pictograms and unsupported mode", async () => {
  await expect(
    compiler.compileCanonicalBoard({
      ...visual,
      layers: [
        { kind: "image", prompt: "remote image", alt: "image", src: "https://example.com/a.png" },
      ],
    })
  ).rejects.toThrow();
  await expect(
    compiler.compileCanonicalBoard({
      ...visual,
      layers: [{ kind: "pictogram", concept: "cat", emojiFallback: "cat" }],
    })
  ).rejects.toThrow();
  await expect(compiler.compileCanonicalBoard({ ...visual, mode: "unicode" })).rejects.toThrow();
});
test("rejects modified, oversized and mismatched artifacts, on the server and in the browser", async () => {
  const board = await compiler.compileCanonicalBoard(visual);
  const browserPng = await readCanonicalPng(board);
  expect(Buffer.from(browserPng).equals(await validateCanonicalBoard(board))).toBe(true);

  const wide = Buffer.from(board.pngDataUrl.slice(22), "base64");
  wide.writeUInt32BE(2049, 16);
  const broken: Record<string, object> = {
    "another picture's fingerprint": { ...board, sha256: "0".repeat(64) },
    "no fingerprint": { ...board, sha256: undefined },
    "the wrong width": { ...board, width: board.width + 1 },
    "a width in words": { ...board, width: String(board.width) },
    "a real picture that is too wide": {
      ...board,
      width: 2049,
      pngDataUrl: `data:image/png;base64,${wide.toString("base64")}`,
      sha256: createHash("sha256").update(wide).digest("hex"),
    },
    "too many bytes": { ...board, pngDataUrl: `data:image/png;base64,${"A".repeat(1400000)}` },
    "a picture from another site": { ...board, pngDataUrl: "https://example.com/a.png" },
    "a picture that can run code": {
      ...board,
      pngDataUrl: board.pngDataUrl.replace("image/png", "image/svg+xml"),
    },
    "a later version": { ...board, version: 2 },
    // What the server sends when a stored picture fails its own check.
    "a refused picture": { version: 0 },
  };
  for (const [name, value] of Object.entries(broken)) {
    const refused = await Promise.all(
      [validateCanonicalBoard(value), readCanonicalPng(value as CanonicalBoard)].map((check) =>
        check.then(
          () => "shown",
          () => "refused"
        )
      )
    );
    expect([name, ...refused]).toEqual([name, "refused", "refused"]);
  }
});
test("rejects clipped layers and active SVG constructs rather than changing the clue", async () => {
  await expect(
    compiler.compileCanonicalBoard({
      ...visual,
      layers: [{ kind: "text", content: "OUTSIDE", emphasis: "large", x: 0, y: 0 }],
    })
  ).rejects.toThrow();
  await expect(
    compiler.compileCanonicalBoard({
      ...visual,
      layers: [
        {
          kind: "pictogram",
          concept: "red",
          emojiFallback: "R",
          svg: '<svg viewBox="0 0 64 64"><image href="https://example.com/x"/></svg>',
        },
      ],
    })
  ).rejects.toThrow();
});
test("preserves semantic SVG color in compiled pixels", async () => {
  const board = await compiler.compileCanonicalBoard({
    ...visual,
    layers: [
      {
        kind: "pictogram",
        concept: "red",
        emojiFallback: "R",
        svg: '<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#ff0000"/></svg>',
      },
    ],
  });
  const pixels = await sharp(await validateCanonicalBoard(board))
    .removeAlpha()
    .raw()
    .toBuffer();
  let red = 0;
  for (let i = 0; i < pixels.length; i += 3)
    if (pixels[i] === 255 && pixels[i + 1] === 0 && pixels[i + 2] === 0) red++;
  expect(red).toBeGreaterThan(1000);
});

test("legacy canonical boards without profile rasters use the shared responsive renderer", async () => {
  const board = await compiler.compileCanonicalBoard(visual);
  const legacyBoard = { ...board, profileVariants: undefined };
  const expected = await renderPuzzleVisualProfiles(visual);
  const actual = await renderPuzzleVisualProfiles({ ...visual, canonicalBoard: legacyBoard });

  expect(actual.map((profile) => profile.width)).toEqual(expected.map((profile) => profile.width));
  expect(actual.map((profile) => profile.height)).toEqual(
    expected.map((profile) => profile.height)
  );
  for (const [index, profile] of actual.entries()) {
    const reference = expected[index]!;
    expect(profile.profileId).toBe(reference.profileId);
    expect(Buffer.from(profile.pixels).equals(reference.pixels)).toBe(true);
  }
}, 30_000);
