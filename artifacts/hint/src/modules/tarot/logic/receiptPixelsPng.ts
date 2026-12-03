/** Lossless RGBA encoding for workers without an OffscreenCanvas encoder. */
export async function receiptPixelsPng(width: number, height: number, pixels: Uint8ClampedArray): Promise<Blob> {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0
    || pixels.length !== width * height * 4) throw new Error("Invalid receipt pixels");
  const stride = width * 4;
  const scanlines = new Uint8Array((stride + 1) * height);
  // Sub filtering preserves each byte while making the flat paper and text
  // compress efficiently. Encoding runs entirely in the receipt worker.
  for (let y = 0; y < height; y++) {
    const input = y * stride, output = y * (stride + 1);
    scanlines[output] = 1;
    for (let x = 0; x < stride; x++) {
      scanlines[output + x + 1] = pixels[input + x] - (x >= 4 ? pixels[input + x - 4] : 0);
    }
  }
  const compressed = new Uint8Array(await new Response(
    new Blob([scanlines]).stream().pipeThrough(new CompressionStream("deflate")),
  ).arrayBuffer());
  const chunk = (name: string, bytes: Uint8Array) => {
    const data = new Uint8Array(bytes.length + 12);
    const view = new DataView(data.buffer);
    view.setUint32(0, bytes.length);
    for (let i = 0; i < 4; i++) data[i + 4] = name.charCodeAt(i);
    data.set(bytes, 8);
    let crc = 0xffffffff;
    for (let i = 4; i < data.length - 4; i++) {
      crc ^= data[i];
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    view.setUint32(data.length - 4, (crc ^ 0xffffffff) >>> 0);
    return data;
  };
  const header = new Uint8Array(13), dimensions = new DataView(header.buffer);
  dimensions.setUint32(0, width); dimensions.setUint32(4, height);
  header[8] = 8; header[9] = 6; // Eight bits per channel, RGBA; no interlacing.
  return new Blob([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header), chunk("IDAT", compressed), chunk("IEND", new Uint8Array()),
  ], { type: "image/png" });
}
