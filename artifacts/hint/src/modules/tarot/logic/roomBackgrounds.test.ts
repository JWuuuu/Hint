import { expect, it } from "vitest";
import { canUseRoomBackground, preferredRoomBackground, selectableBackgrounds } from "./roomBackgrounds";

it("offers only the seven free backgrounds until the pack is verified", () => {
  const free = ["stars", "dawn", "sea", "silk", "eclipse", "aurora", "dunes"];
  expect(selectableBackgrounds(false).map(item => item.id)).toEqual(free);
  expect(selectableBackgrounds(true).map(item => item.id)).toEqual([...free, "wisteria", "lotus"]);
  for (const id of ["wisteria", "lotus"]) {
    expect(canUseRoomBackground(id, false)).toBe(false);
    expect(canUseRoomBackground(id, true)).toBe(true);
  }
});

it("never unlocks unknown or retired IDs for new draws", () => {
  for (const id of ["moon", "jade", "unknown", "__proto__", null]) {
    expect(canUseRoomBackground(id, true)).toBe(false);
    expect(canUseRoomBackground(preferredRoomBackground(id), false)).toBe(true);
  }
});
