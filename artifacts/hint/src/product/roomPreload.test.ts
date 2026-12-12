import { expect, it, vi } from "vitest";
vi.mock("../modules/tarot", () => ({ TarotRoom: () => null }));
vi.mock("../modules/features/AstrologyView", () => ({ AstrologyView: () => null }));
import { astrology, tarot } from "./roomPreload";
it("shares the resolved component with navigation so a warm entry does not suspend again", async () => {
  expect(tarot.current()).toBeUndefined();
  const pending = tarot.load();
  expect(tarot.load()).toBe(pending);
  const ready = await pending;
  expect(tarot.current()).toBe(ready);
  expect(ready.TarotRoom).toBeTypeOf("function");
});
it("keeps the two room modules separate and exposes astrology only after it resolves", async () => {
  expect(astrology.current()).toBeUndefined();
  const ready = await astrology.load();
  expect(astrology.current()).toBe(ready);
  expect(astrology.current()).not.toBe(tarot.current());
});
