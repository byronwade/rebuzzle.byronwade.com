/** Phones and browsers ask for these pictures by name and say nothing when one is missing. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RebuzzleMark } from "@/components/brand/RebuzzleLogo";

const read = (file: string) => readFileSync(join(__dirname, "../../../public", file));
const manifest = JSON.parse(read("manifest.json").toString());

/** "192x192", from the header of the PNG itself. */
const sizeOf = (file: string) => {
  const png = read(file);
  return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
};

it("ships every picture the manifest names, at the size it claims", () => {
  const pictures = [...manifest.icons, ...manifest.screenshots].filter(
    ({ type }) => type === "image/png"
  );
  expect(pictures.length).toBeGreaterThan(4);
  for (const { src, sizes } of pictures) expect(`${src} ${sizeOf(src)}`).toBe(`${src} ${sizes}`);
});

it("ships the pictures a reminder shows", () => {
  const names = Array.from(
    read("sw.js")
      .toString()
      .matchAll(/"(\/[^"]+\.png)"/g),
    ([, src]) => src
  );
  expect(names).toEqual(["/icon-192x192.png", "/badge-96x96.png"]);
  for (const src of names) expect(src).toContain(sizeOf(src as string));
});

it("draws the same Eve as the header", () => {
  const paths = (svg: string) => Array.from(svg.matchAll(/ d="([^"]+)"/g), ([, d]) => d);
  const eve = paths(renderToStaticMarkup(createElement(RebuzzleMark)));
  expect(eve).toHaveLength(3);
  for (const file of [
    "icon.svg",
    "favicon.svg",
    "brand/logo-mark.svg",
    "brand/logo-mark-light.svg",
    "brand/logo-lockup.svg",
  ]) {
    expect(paths(read(file).toString())).toEqual(eve);
  }
  expect(sizeOf("brand/favicon-16.png")).toBe("16x16");
  expect(sizeOf("brand/favicon-32.png")).toBe("32x32");
  expect(sizeOf("brand/logo-mark.png")).toBe("512x512");
  expect(sizeOf("brand/logo-mark-light.png")).toBe("512x512");
  expect(sizeOf("brand/logo-lockup.png")).toBe("424x88");
  expect(sizeOf("brand/logo-email.png")).toBe("318x66");
});
