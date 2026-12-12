// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { followKeyboard, usesContentSizing } from "./iosKeyboard";

const root = document.documentElement;
const inset = () => root.style.getPropertyValue("--hint-keyboard-inset");
const show = (height: number, type = "keyboardWillShow") =>
  window.dispatchEvent(Object.assign(new Event(type), { keyboardHeight: height }));
let stop: (() => void) | undefined;

afterEach(() => {
  stop?.();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("uses the native frame immediately and ignores a later visual viewport resize", () => {
  stop = followKeyboard();
  show(336.4);
  expect(inset()).toBe("336px");
  expect(root.dataset.hintKeyboard).toBe("open");
  window.dispatchEvent(new Event("resize"));
  expect(inset()).toBe("336px");
  show(370, "keyboardDidShow");
  expect(inset()).toBe("370px");
  window.dispatchEvent(new Event("keyboardWillHide"));
  expect(inset()).toBe("0px");
  expect(root.dataset.hintKeyboard).toBe("closed");
  stop();
  show(300);
  expect(inset()).toBe("0px");
});

it("clears a missed hide and rejects invalid heights", () => {
  stop = followKeyboard();
  for (const height of [NaN, Infinity, -10, 0, window.innerHeight + 10]) {
    show(320);
    show(height);
    expect(inset()).toBe("0px");
  }
  show(320);
  window.dispatchEvent(new Event("keyboardDidHide"));
  expect(inset()).toBe("0px");
});

it("reveals a covered inline field inside its own scroll area and leaves pinned inputs alone", () => {
  vi.stubGlobal("innerHeight", 800);
  document.body.innerHTML = '<section style="overflow-y:auto"><textarea>Test</textarea><div data-keyboard-bar><input></div></section>';
  const panel = document.querySelector("section")!;
  const field = document.querySelector("textarea")!;
  vi.spyOn(panel, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 390, 800));
  vi.spyOn(field, "getBoundingClientRect").mockReturnValue(new DOMRect(20, 530, 300, 44));
  stop = followKeyboard();
  field.focus();
  field.setSelectionRange(1, 3);
  show(300);
  expect(panel.scrollTop).toBe(86);
  expect([field.selectionStart, field.selectionEnd]).toEqual([1, 3]);
  expect(window.scrollY).toBe(0);
  document.querySelector("input")!.focus();
  expect(panel.hasAttribute("data-keyboard-scroll")).toBe(false);
  expect(panel.scrollTop).toBe(86);
});

it("only uses native content sizing on iOS when supported", () => {
  vi.stubGlobal("CSS", { supports: () => true });
  expect(usesContentSizing()).toBe(false);
  root.dataset.hintPlatform = "ios";
  try {
    expect(usesContentSizing()).toBe(true);
    vi.stubGlobal("CSS", { supports: () => false });
    expect(usesContentSizing()).toBe(false);
  } finally {
    delete root.dataset.hintPlatform;
  }
});
