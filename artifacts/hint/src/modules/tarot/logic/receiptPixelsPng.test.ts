import { crc32, inflateSync } from "node:zlib";
import { expect, it } from "vitest";
import { receiptPixelsPng } from "./receiptPixelsPng";

it("encodes full RGBA pixels, transparency and dimensions as a valid lossless PNG", async () => {
  const width = 37, height = 23;
  const pixels = Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => (i * 71 + Math.floor(i / 13)) % 256);
  const blob = await receiptPixelsPng(width, height, pixels);
  expect(blob.type).toBe("image/png");
  const bytes = Buffer.from(await blob.arrayBuffer());
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks: string[] = [], compressed: Buffer[] = [];
  for (let offset = 8; offset < bytes.length;) {
    const size = bytes.readUInt32BE(offset), name = bytes.toString("ascii", offset + 4, offset + 8);
    const data = bytes.subarray(offset + 8, offset + 8 + size);
    expect(crc32(bytes.subarray(offset + 4, offset + 8 + size))).toBe(bytes.readUInt32BE(offset + 8 + size));
    chunks.push(name);
    if (name === "IHDR") {
      expect([data.readUInt32BE(0), data.readUInt32BE(4)]).toEqual([width, height]);
      expect([...data.subarray(8)]).toEqual([8, 6, 0, 0, 0]);
    }
    if (name === "IDAT") compressed.push(data);
    offset += size + 12;
  }
  expect(chunks).toEqual(["IHDR", "IDAT", "IEND"]);
  const raw = inflateSync(Buffer.concat(compressed)), stride = width * 4;
  expect(raw.length).toBe((stride + 1) * height);
  const decoded = new Uint8Array(pixels.length);
  for (let y = 0; y < height; y++) {
    expect(raw[y * (stride + 1)]).toBe(1);
    for (let x = 0; x < stride; x++) decoded[y * stride + x] = raw[y * (stride + 1) + x + 1] + (x < 4 ? 0 : decoded[y * stride + x - 4]);
  }
  expect([...decoded]).toEqual([...pixels]);
});

it.each([[0, 1], [1, -1], [1.5, 2], [3, 4]])("rejects invalid geometry or missing pixels: %s by %s", async (width, height) => {
  await expect(receiptPixelsPng(width, height, new Uint8ClampedArray())).rejects.toThrow("Invalid receipt pixels");
});
