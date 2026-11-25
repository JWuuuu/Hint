import { expect, it } from "vitest";
import { actionsNeedStacking, type ActionLabel } from "./receiptActionLayout";

// Half an em per character is close to the app's sans-serif; the rule itself only compares widths.
const label = (text: string, fontSize: number): ActionLabel => ({ text, fontSize, inset: 18, measure: word => [...word].length * fontSize * .5 });
const row = (texts: string[], fontSize: number) => texts.map(text => label(text, fontSize));
const EN = ["Print again", "Save image", "Share receipt"], ES = ["Volver a imprimir", "Guardar imagen", "Compartir recibo"];

it("keeps three columns while every whole word fits one", () => {
  expect(actionsNeedStacking(343, row(EN, 12))).toBe(false);
  expect(actionsNeedStacking(343, row(ES, 12))).toBe(false);
  // 375 wide at 200% text: "receipt" still fits a column once the icon gives way.
  expect(actionsNeedStacking(343, row(EN, 24))).toBe(false);
  // 440 wide at 200% text: "Compartir" fits.
  expect(actionsNeedStacking(408, row(ES, 24))).toBe(false);
});

it("stacks the actions when a whole word cannot fit a column", () => {
  // 375 wide at 200% text: "Compartir" needs about 108 px and a column offers 91.
  expect(actionsNeedStacking(343, row(ES, 24))).toBe(true);
  expect(actionsNeedStacking(343, row(["Print", "Save", "Incomprehensibilities"], 12))).toBe(true);
});

it("counts the icon's space only while the icon is shown", () => {
  // A 10em column keeps its icon (shown from 7em): an 8.5em word no longer fits beside it.
  const wide = [{ text: "Abcdefghijklmnop", fontSize: 12, inset: 18, measure: () => 102 }];
  expect(actionsNeedStacking(120, wide)).toBe(true);
  expect(actionsNeedStacking(160, wide)).toBe(false);
});

it("does not stack for Chinese or Japanese, which wrap between characters", () => {
  expect(actionsNeedStacking(343, row(["再次打印", "保存图片", "分享小票"], 24))).toBe(false);
  expect(actionsNeedStacking(343, row(["もう一度印刷", "画像を保存", "レシートを共有"], 24))).toBe(false);
});

it("ignores a row that has not been laid out yet", () => {
  expect(actionsNeedStacking(0, row(ES, 24))).toBe(false);
  expect(actionsNeedStacking(343, [])).toBe(false);
});
