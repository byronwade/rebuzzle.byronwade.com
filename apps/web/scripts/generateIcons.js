/**
 * Draws every icon of the game from Eve, the mark in src/components/brand/RebuzzleLogo.tsx.
 * Run it again after changing the mark: pnpm generate:icons
 */

const { writeFile } = require("node:fs/promises");
const { join } = require("node:path");
const sharp = require("sharp");

const EYES = "M13 16v3m11-3v3";
const SMILE = "M13 26Q18.5 31.5 24 26";
const SPARK = "M33 .5 35 5 40 7 35 9 33 14 31 9 26 7 31 5Z";

const face = `<path stroke="#fff" stroke-linecap="round" stroke-width="4" d="${EYES}"/><path stroke="#fff" stroke-linecap="round" stroke-width="2.8" d="${SMILE}"/>`;
const spark = `<path fill="#ffc73d" stroke="#191e32" stroke-linejoin="round" d="${SPARK}"/>`;
const svg = (viewBox, size, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="${viewBox}"${size ? ` width="${size}" height="${size}"` : ""}>${body}</svg>`;

/** The mark itself, on nothing. */
const mark = (size) =>
  svg(
    "-1 -1 43 43",
    size,
    `<g transform="rotate(-6 20 20)"><rect width="33" height="32" x="2" y="7" fill="#142976" rx="10"/><rect width="33" height="32" x="2" y="5" fill="#264fc5" rx="10"/>${face}${spark}</g>`
  );

/**
 * The tile grown to the edges, for phones that cut an icon into their own shape. Everything that
 * matters stays inside the middle 80%, which no shape cuts into.
 */
const tile = (size) =>
  svg(
    "0 0 512 512",
    size,
    `<path fill="#264fc5" d="M0 0h512v512H0z"/><g transform="translate(236 296) rotate(-6) scale(12.5) translate(-18.5 -22.5)">${face}</g><g transform="translate(362 160) rotate(-6) scale(8) translate(-33 -7.25)">${spark}</g>`
  );

/** Android draws only the outline of a badge, in one colour, so the face is a hole in the tile. */
const badge = (size) =>
  svg(
    "0 0 42 42",
    size,
    `<mask id="face" width="42" height="42" x="0" y="0" maskUnits="userSpaceOnUse"><path fill="#fff" d="M0 0h42v42H0z"/><path stroke="#000" stroke-linecap="round" stroke-width="4.4" d="M14.5 17v3m13-3v3"/><path stroke="#000" stroke-linecap="round" stroke-width="3.4" d="M14.5 27.5q6.5 6 13 0"/></mask><rect width="38" height="38" x="2" y="2" fill="#fff" mask="url(#face)" rx="11"/>`
  );

const png = (drawing) => sharp(Buffer.from(drawing)).png({ compressionLevel: 9 }).toBuffer();

/** An .ico file is a small table of contents followed by ordinary PNG files. */
async function ico(sizes) {
  const images = await Promise.all(sizes.map((size) => png(mark(size))));
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach((image, index) => {
    const at = 6 + 16 * index;
    head.writeUInt8(sizes[index], at);
    head.writeUInt8(sizes[index], at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(image.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += image.length;
  });
  return Buffer.concat([head, ...images]);
}

/** The mark on a warm light tile, for dark surfaces. */
const lightMark = (size) =>
  svg(
    "-1 -1 43 43",
    size,
    `<g transform="rotate(-6 20 20)"><rect width="33" height="32" x="2" y="7" fill="#cfc7b8" rx="10"/><rect width="33" height="32" x="2" y="5" fill="#f7f4ee" rx="10"/><path stroke="#264fc5" stroke-linecap="round" stroke-width="4" d="${EYES}"/><path stroke="#264fc5" stroke-linecap="round" stroke-width="2.8" d="${SMILE}"/>${spark}</g>`
  );

/** Eve beside the Rebuzzle wordmark, for email headers and brand lockups. */
const lockup = (width, height) =>
  `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 212 44"${
    width && height ? ` width="${width}" height="${height}"` : ""
  }><g transform="translate(2 1) rotate(-6 20 20)"><rect width="33" height="32" x="2" y="7" fill="#142976" rx="10"/><rect width="33" height="32" x="2" y="5" fill="#264fc5" rx="10"/>${face}${spark}</g><text x="52" y="30" fill="#201b14" font-family="Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif" font-size="24" font-weight="700" letter-spacing="-0.96">Rebuzzle</text></svg>`;

async function main() {
  const files = {
    "icon.svg": mark(),
    "favicon.svg": mark(),
    "favicon.ico": await ico([16, 32, 48]),
    "icon-192x192.png": await png(mark(192)),
    "icon-512x512.png": await png(mark(512)),
    "icon-maskable-192x192.png": await png(tile(192)),
    "icon-maskable-512x512.png": await png(tile(512)),
    "apple-touch-icon.png": await png(tile(180)),
    "badge-96x96.png": await png(badge(96)),
    "brand/favicon-16.png": await png(mark(16)),
    "brand/favicon-32.png": await png(mark(32)),
    "brand/logo-mark.svg": mark(),
    "brand/logo-mark.png": await png(mark(512)),
    "brand/logo-mark-light.svg": lightMark(),
    "brand/logo-mark-light.png": await png(lightMark(512)),
    "brand/logo-lockup.svg": lockup(),
    "brand/logo-lockup.png": await png(lockup(424, 88)),
    "brand/logo-email.png": await png(lockup(318, 66)),
  };
  for (const [name, content] of Object.entries(files)) {
    await writeFile(join(__dirname, "../public", name), content);
    console.log(`public/${name}  ${content.length} bytes`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
