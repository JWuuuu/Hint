import { expect, it } from "vitest";
import { createConstellationRenderer, textClearance, type TextBox } from "./constellationBackground";

/** A canvas stand-in that records each shining star: its centre and how bright its core is drawn. */
function recordingContext() {
  const stars: { x: number; y: number; alpha: number }[] = [];
  const gradient = () => ({ addColorStop: () => undefined });
  const context = {
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {},
    quadraticCurveTo() {}, closePath() {}, fillRect() {}, clearRect() {},
    lineCap: "", lineJoin: "", strokeStyle: "", fillStyle: "", lineWidth: 1,
    createLinearGradient: gradient,
    createRadialGradient(x: number, y: number) {
      const star = { x, y, alpha: 0 };
      stars.push(star);
      return { addColorStop: (_: number, colour: string) => { star.alpha = Math.max(star.alpha, Number(colour.split(",")[3]?.replace(")", "")) || 0); } };
    },
  };
  return { context: context as unknown as CanvasRenderingContext2D, stars };
}

const W = 440, H = 956;
const MAX_RAY = 18 * Math.min(W / 402, H / 874);
/** Roughly the Today page: a title block, the energy row and the room tiles, full width. */
const WORDS: TextBox[] = [
  { left: 20, top: 110, right: 300, bottom: 240 },
  { left: 20, top: 360, right: 420, bottom: 520 },
  { left: 20, top: 600, right: 420, bottom: 720 },
];

function run(boxes: TextBox[]) {
  const renderer = createConstellationRenderer();
  const shining: { x: number; y: number; alpha: number }[] = [];
  for (let t = 0; t <= 120; t += .1) {
    const { context, stars } = recordingContext();
    renderer.draw(context, W, H, t, { strength: .65, motion: .55, glow: .95, theme: "dark",
      clearance: (x, y, reach) => textClearance(boxes, x, y, reach) });
    shining.push(...stars.filter(star => star.alpha > .02));
  }
  return shining;
}

it("never lets a star shine over the words, or close enough for its rays to reach them", () => {
  const shining = run(WORDS);
  for (const star of shining) {
    // Check the actual ray length independently of the renderer's fade function.
    for (const box of WORDS) {
      const dx = Math.max(box.left - star.x, 0, star.x - box.right);
      const dy = Math.max(box.top - star.y, 0, star.y - box.bottom);
      expect(Math.hypot(dx, dy)).toBeGreaterThan(MAX_RAY);
    }
  }
});

it("keeps the sky shining around the words", () => {
  const open = run([]);
  const withWords = run(WORDS);
  expect(open.length).toBeGreaterThan(200);
  // Fewer places to shine, but the stars still come and go through the two minutes.
  expect(withWords.length).toBeGreaterThan(open.length * .25);
});

it("dims a shining star as words move over it, without snapping it off", () => {
  const box: TextBox = { left: 100, top: 100, right: 200, bottom: 120 };
  expect(textClearance([box], 150, 110, 22)).toBe(0);
  expect(textClearance([box], 150, 100 - 22, 22)).toBe(1);
  expect(textClearance([box], 150, 100 - 12, 22)).toBe(0);
  const halfway = textClearance([box], 150, 100 - 18, 22);
  expect(halfway).toBeGreaterThan(0);
  expect(halfway).toBeLessThan(1);
  expect(textClearance([], 150, 110, 22)).toBe(1);
});
