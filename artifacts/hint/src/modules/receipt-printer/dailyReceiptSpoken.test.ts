/** @vitest-environment jsdom */
import { expect, it } from "vitest";
import { getDailyReport } from "../home/data/dailyReport";
import { buildDailyReceiptArtwork } from "./dailyReceiptArtwork";
import { buildDailyReceiptModel } from "./receiptModel";
import { receiptText } from "./receiptStrings";

const measure = (value: string, size: number) => [...value].length * size * .48;
const LANGUAGES = ["en", "zh", "es", "ja", "ko"] as const;

function spoken(language: (typeof LANGUAGES)[number], includeScores = true, attachedToRoll = true) {
  const report = getDailyReport({ anonId: "spoken-fixture", date: new Date(2026, 8, 1), language });
  const model = buildDailyReceiptModel(report, language, includeScores);
  const document = new DOMParser().parseFromString(buildDailyReceiptArtwork(model, measure, "/card.jpg", attachedToRoll).svg, "image/svg+xml");
  expect(document.querySelector("parsererror")).toBeNull();
  const svg = document.documentElement;
  const described = svg.getAttribute("aria-describedby");
  const description = described ? [...svg.querySelectorAll("desc")].find(node => node.getAttribute("id") === described)?.textContent ?? "" : "";
  return { model, svg, description };
}
/** Each part is spoken, in the order it is printed. */
function expectInOrder(description: string, parts: string[]) {
  let from = 0;
  for (const part of parts) {
    const at = description.indexOf(part, from);
    expect(at, `"${part}" is spoken after position ${from} in: ${description}`).toBeGreaterThanOrEqual(0);
    from = at + part.length;
  }
}

it.each(LANGUAGES)("speaks the whole %s Daily receipt: card, orientation, message, scores and lucky items", language => {
  const { model, svg, description } = spoken(language);
  // The short name stays as it was; the letter itself is the description.
  expect(svg.getAttribute("role")).toBe("img");
  expect(svg.getAttribute("aria-label")).toBe(`${model.title}, ${model.date}, ${model.cards[0].name}`);
  expect(model.daily?.scores).toHaveLength(5);
  expect(model.daily?.lucky.map(item => item.key)).toEqual(["color", "number"]);
  expectInOrder(description, [
    model.cards[0].name, receiptText(language, "upright"), model.insight,
    ...model.daily!.scores.flatMap(score => [score.label, String(score.score)]),
    ...model.daily!.lucky.flatMap(item => [item.label, item.value]),
    model.labels.footer,
  ]);
});

it("speaks a saved earlier-day receipt without inventing scores that were not recorded", () => {
  const { model, description } = spoken("en", false);
  expectInOrder(description, [model.cards[0].name, "Upright", model.insight, model.labels.footer]);
  for (const label of ["Love", "Wealth", "Lucky"]) expect(description).not.toContain(label);
});

it("speaks only what is printed, on the roll and in the exported image alike", () => {
  const roll = spoken("en"), exported = spoken("en", true, false);
  expect(roll.description).not.toBe("");
  expect(exported.description).toBe(roll.description);
  expect(roll.description).not.toContain(receiptText("en", "energy"));
  expect(roll.description).not.toMatch(/undefined|null|NaN|\[object/);
});
