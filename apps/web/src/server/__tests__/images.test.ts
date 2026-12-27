import image from "../images.worker";

it("renders a bounded SVG through the Worker image pipeline", async () => {
  const bytes = await image(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#ffffff"/><text x="1" y="24" font-family="Inter" font-size="20">Hi</text></svg>'
    )
  )
    .png()
    .toBuffer();
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(await image(bytes).metadata()).toMatchObject({ width: 32, height: 32, format: "png" });
  const { data, info } = await image(bytes)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect(info.channels).toBe(3);
  expect(data.some((value) => value < 128)).toBe(true);
  const scaled = await image(bytes)
    .resize(128, 128, { kernel: image.kernel.nearest })
    .png()
    .toBuffer();
  expect(await image(scaled).metadata()).toMatchObject({ width: 128, height: 128 });
});

it("rejects invalid image bytes", async () => {
  await expect(image(Buffer.from("invalid png")).metadata()).rejects.toThrow("Unsupported");
});
