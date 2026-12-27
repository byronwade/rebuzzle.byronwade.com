import { Resvg } from "@cf-wasm/resvg/workerd";
import { convertIndexedToRgb, decode, encode } from "fast-png";
import fontUrl from "./assets/Inter.ttf?inline";

type Resize = {
  width?: number;
  height?: number;
  fit?: string;
  background?: string;
  kernel?: string;
};
type Pixels = { width: number; height: number; channels: number; data: Uint8Array };
const font = Uint8Array.from(atob(fontUrl.slice(fontUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0));
function rgb(color: string) {
  return [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
}
function decodePixels(input: Uint8Array): Pixels {
  // Bound dimensions before allocating the decoded image.
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  if (
    input.length < 24 ||
    view.getUint32(0) !== 0x89504e47 ||
    view.getUint32(16) * view.getUint32(20) > 2048 * 2048
  )
    throw new Error("Unsupported or oversized PNG");
  let image = decode(input);
  if (image.palette)
    image = {
      ...image,
      data: convertIndexedToRgb(image),
      channels: image.palette[0]?.length === 4 ? 4 : 3,
    };
  if (image.depth !== 8) throw new Error("Only 8-bit PNG images are supported");
  return { ...image, data: new Uint8Array(image.data) };
}
function resizePixels(source: Pixels, options: Resize): Pixels {
  const width = options.width ?? Math.round((source.width * options.height!) / source.height);
  const height = options.height ?? Math.round((source.height * width) / source.width);
  if (width < 1 || height < 1 || width * height > 2048 * 2048)
    throw new Error("Invalid image dimensions");
  const data = new Uint8Array(width * height * 4);
  const bg = rgb(options.background ?? "#000000");
  const contain = options.fit === "contain";
  const ratio = Math.min(width / source.width, height / source.height);
  const drawWidth = contain ? Math.max(1, Math.round(source.width * ratio)) : width;
  const drawHeight = contain ? Math.max(1, Math.round(source.height * ratio)) : height;
  const offsetX = Math.floor((width - drawWidth) / 2),
    offsetY = Math.floor((height - drawHeight) / 2);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const to = (y * width + x) * 4;
      if (x < offsetX || x >= offsetX + drawWidth || y < offsetY || y >= offsetY + drawHeight) {
        data.set([...bg, options.background ? 255 : 0], to);
        continue;
      }
      const sx = Math.min(source.width - 1, Math.floor(((x - offsetX) * source.width) / drawWidth));
      const sy = Math.min(
        source.height - 1,
        Math.floor(((y - offsetY) * source.height) / drawHeight)
      );
      const from = (sy * source.width + sx) * source.channels;
      const gray = source.channels < 3;
      data[to] = source.data[from]!;
      data[to + 1] = source.data[from + (gray ? 0 : 1)]!;
      data[to + 2] = source.data[from + (gray ? 0 : 2)]!;
      data[to + 3] =
        source.channels === 2
          ? source.data[from + 1]!
          : source.channels === 4
            ? source.data[from + 3]!
            : 255;
    }
  return { width, height, channels: 4, data };
}
/** The small image pipeline used by puzzle rendering, implemented with WASM and JS. */
class ImagePipeline {
  private size?: Resize;
  private background?: string;
  private rawOutput = false;
  private withoutAlpha = false;
  constructor(private input: Uint8Array) {}
  resize(width: number | Resize, height?: number, options: Resize = {}) {
    this.size = typeof width === "number" ? { ...options, width, height } : width;
    return this;
  }
  flatten({ background }: { background: string }) {
    this.background = background;
    return this;
  }
  removeAlpha() {
    this.withoutAlpha = true;
    return this;
  }
  raw() {
    this.rawOutput = true;
    return this;
  }
  png() {
    return this;
  }
  private async pixels(): Promise<Pixels> {
    let image: Pixels;
    const text = new TextDecoder().decode(this.input.subarray(0, 256));
    if (text.includes("<svg") || text.includes("<?xml")) {
      const svg = new TextDecoder()
        .decode(this.input)
        .replace(/<svg\b([^>]*)>/, (tag, attributes: string) =>
          /xmlns\s*=/.test(attributes)
            ? tag
            : `<svg xmlns="http://www.w3.org/2000/svg"${attributes}>`
        );
      const renderer = await Resvg.async(svg, {
        font: {
          fontBuffers: [font],
          defaultFontFamily: "Inter",
          sansSerifFamily: "Inter",
          monospaceFamily: "Inter",
        },
        ...(this.size?.width ? { fitTo: { mode: "width", value: this.size.width } } : {}),
      });
      try {
        if (renderer.width * renderer.height > 2048 * 2048) throw new Error("Oversized SVG");
        const rendered = renderer.render();
        try {
          const data = rendered.pixels.slice();
          // resvg exposes premultiplied RGBA; PNG stores straight alpha.
          for (let i = 0; i < data.length; i += 4) {
            const alpha = data[i + 3]!;
            if (alpha > 0 && alpha < 255)
              for (let c = 0; c < 3; c++)
                data[i + c] = Math.min(255, Math.round((data[i + c]! * 255) / alpha));
          }
          image = { width: rendered.width, height: rendered.height, channels: 4, data };
        } finally {
          rendered.free();
        }
      } finally {
        renderer.free();
      }
    } else image = decodePixels(this.input);
    if (this.size) image = resizePixels(image, this.size);
    if (this.background || this.withoutAlpha) {
      const bg = rgb(this.background ?? "#ffffff"),
        data = new Uint8Array(image.width * image.height * 3);
      for (let i = 0; i < image.width * image.height; i++) {
        const alpha = image.channels === 4 ? image.data[i * 4 + 3]! / 255 : 1;
        for (let c = 0; c < 3; c++)
          data[i * 3 + c] = Math.round(
            image.data[i * image.channels + Math.min(c, image.channels - 1)]! * alpha +
              bg[c]! * (1 - alpha)
          );
      }
      image = { ...image, channels: 3, data };
    }
    return image;
  }
  async metadata() {
    const image = await this.pixels();
    return { width: image.width, height: image.height, format: "png", pages: 1 };
  }
  async toBuffer(options: {
    resolveWithObject: true;
  }): Promise<{ data: Buffer; info: { width: number; height: number; channels: number } }>;
  async toBuffer(): Promise<Buffer>;
  async toBuffer(options?: {
    resolveWithObject: true;
  }): Promise<
    Buffer | { data: Buffer; info: { width: number; height: number; channels: number } }
  > {
    const image = await this.pixels();
    const data = Buffer.from(this.rawOutput ? image.data : encode({ ...image, depth: 8 }));
    if (options)
      return { data, info: { width: image.width, height: image.height, channels: image.channels } };
    return data;
  }
}
function image(input: Uint8Array, _options?: { density?: number; limitInputPixels?: number }) {
  return new ImagePipeline(input);
}
image.kernel = { nearest: "nearest" };
export default image;
