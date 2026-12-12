import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { copyMobileTarot, mobileDecks } from "../../../../scripts/mobileTarot";
import { RITUAL_TAROT_DECK } from "./createHiddenDeck";

const source = resolve("public/brand/tarot");
const optimized = resolve("mobile-tarot");
const staging = () => mkdtempSync(resolve("node_modules/tarot-test-"));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("ships every selectable card and archived print at its mobile URL", async () => {
  vi.stubEnv("MODE", "mobile");
  vi.resetModules();
  const { CARD_FACE_STYLES } = await import("../../hold/useHoldFlow");
  const { getTarotCardImage } = await import("./cardImageMap");
  const { ORIGINAL_TAROT_CARD_BACK_ID, TAROT_CARD_BACK_CHOICES, isTarotCardBackId } = await import("./cardBacks");
  const root = staging();
  try {
    const out = join(root, "brand/tarot");
    copyMobileTarot(source, optimized, out);
    expect(CARD_FACE_STYLES.map(face => face.id)).toEqual(mobileDecks);
    expect(readdirSync(join(out, "decks")).sort()).toEqual([...mobileDecks].sort());
    const files = new Set<string>();
    for (const { id, image } of TAROT_CARD_BACK_CHOICES) {
      expect(isTarotCardBackId(id)).toBe(true);
      expect(id).toMatch(/\.png$/);
      expect(image).toContain(id.replace(/\.png$/, ".webp?v=20261212-webp"));
      const file = join(root, image.split("?")[0]!);
      const bytes = readFileSync(file);
      expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
      expect(bytes.toString("ascii", 12, 16)).toBe("VP8L");
      const size = bytes.readUInt32LE(21);
      const daily = id === ORIGINAL_TAROT_CARD_BACK_ID;
      expect((size & 0x3fff) + 1).toBeGreaterThanOrEqual(daily ? 609 : 411);
      expect(((size >>> 14) & 0x3fff) + 1).toBeGreaterThanOrEqual(daily ? 978 : 678);
      files.add(file);
    }
    expect(files.size).toBe(62);
    for (const { cardId } of RITUAL_TAROT_DECK) {
      for (const deck of [...mobileDecks, "original"] as const) {
        const url = getTarotCardImage(cardId, deck)!;
        if (deck === "hint-classic") expect(url).toMatch(/\.jpg\?v=20261212-progressive$/);
        if (deck === "original") expect(url).toMatch(/\.jpg\?v=20260616$/);
        const file = join(root, url.split("?")[0]!);
        expect(statSync(file).size).toBeGreaterThan(0);
        files.add(file);
      }
      expect(getTarotCardImage(cardId, "classic-remake")).toBe(getTarotCardImage(cardId, "hint-classic"));
    }
    expect(files.size).toBe(62 + 5 * 78);
    const shipped = readdirSync(out, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile());
    expect(shipped).toHaveLength(files.size);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it("keeps the original URLs outside the mobile build", async () => {
  const { TAROT_CARD_BACK_CHOICES } = await import("./cardBacks");
  const { getTarotCardImage } = await import("./cardImageMap");
  for (const { id, image } of TAROT_CARD_BACK_CHOICES) expect(image).toContain(id + "?v=20261209-full-bleed-recrop");
  expect(getTarotCardImage("19-sun", "hint-classic")).toMatch(/19-TheSun\.jpg\?v=20261212$/);
});

it("fails the mobile copy if the optimized backs are missing", () => {
  const root = staging();
  try {
    expect(() => copyMobileTarot(source, join(root, "missing"), join(root, "out"))).toThrow(/\.webp/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
