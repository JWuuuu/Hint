import { expect, type Page } from './fixtures';

/** Observe the actual SVG supplied to the PNG encoder, before opening the printer. */
export async function watchReceiptExport(page: Page) {
  await page.evaluate(() => {
    const captures: Promise<string>[] = [];
    Object.assign(window, { receiptExportCaptures: captures });
    const sources = new Map<string, Promise<string>>();
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob: Blob | MediaSource) => {
      const url = create(blob);
      if (blob instanceof Blob && blob.type.startsWith('image/svg+xml')) sources.set(url, blob.text());
      return url;
    };
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, image: CanvasImageSource, ...coordinates: number[]) {
      if (this.canvas.width === 1300 && image instanceof HTMLImageElement) {
        const source = sources.get(image.src);
        if (source) captures.push(source);
      }
      Reflect.apply(draw, this, [image, ...coordinates]);
    };
  });
}

export async function exportedReceipt(page: Page) {
  return page.evaluate(async () => {
    const state = window as unknown as { receiptExportCaptures: Promise<string>[] };
    const captures = await Promise.all(state.receiptExportCaptures);
    const source = captures.filter(svg => svg.includes('data-receipt-card')).at(-1);
    if (!source) throw new Error('No Tarot receipt reached the PNG encoder');
    const documentSvg = new DOMParser().parseFromString(source, 'image/svg+xml');
    const svg = documentSvg.documentElement;
    const cards = [...svg.querySelectorAll('[data-receipt-card]')].map(card => {
      const image = card.querySelector('image')!;
      return { image: image.getAttribute('href'), rotation: image.getAttribute('transform'), width: Number(image.getAttribute('width')), height: Number(image.getAttribute('height')) };
    });
    const entries = [...svg.querySelectorAll('[data-card-text="name"]')].map(name => {
      const row = name.parentElement!;
      return { name: name.textContent, position: row.querySelector('[data-card-text="position"]')?.textContent, meaning: row.querySelector('[data-card-text="meaning"]')?.textContent };
    });
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;pointer-events:none';
    host.innerHTML = source;
    document.body.append(host);
    const rendered = host.querySelector('svg')!;
    const paper = rendered.getBoundingClientRect();
    const bounds = [...rendered.querySelectorAll('[data-receipt-card] image, [data-receipt-meaning] text')].map(element => {
      const box = element.getBoundingClientRect();
      return { text: element.textContent, left: box.left - paper.left, right: box.right - paper.left, top: box.top - paper.top, bottom: box.bottom - paper.top };
    });
    host.remove();
    return { source, text: svg.textContent ?? '', description: svg.getAttribute('aria-label') ?? '', width: Number(svg.getAttribute('width')), height: Number(svg.getAttribute('height')), cards, entries, bounds };
  });
}

export function expectReceiptPng(bytes: Buffer, receipt: Awaited<ReturnType<typeof exportedReceipt>>) {
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  // The approved illustrated paper is 650 CSS px wide and exports at 2x.
  expect(receipt.width).toBe(650);
  expect(bytes.readUInt32BE(16)).toBe(1300);
  expect(bytes.readUInt32BE(20)).toBe(receipt.height * 2);
  expect(receipt.height).toBeGreaterThan(650);
  expect(receipt.height).toBeLessThanOrEqual(4096);
  expect(bytes.byteLength).toBeGreaterThan(50_000);
  expect(receipt.cards.length).toBeGreaterThan(0);
  for (const card of receipt.cards) {
    expect(card.image).toMatch(/^data:image\//);
    // The accepted seven-card spread uses 66 SVG units (132 exported pixels).
    expect(card.width).toBeGreaterThanOrEqual(66);
    expect(card.height).toBeGreaterThan(card.width);
  }
  for (const box of receipt.bounds) {
    expect(box.left, box.text ?? 'card left edge').toBeGreaterThanOrEqual(0);
    expect(box.right, box.text ?? 'card right edge').toBeLessThanOrEqual(receipt.width);
    expect(box.top, box.text ?? 'card top edge').toBeGreaterThanOrEqual(0);
    expect(box.bottom, box.text ?? 'card bottom edge').toBeLessThanOrEqual(receipt.height - 22);
  }
}
