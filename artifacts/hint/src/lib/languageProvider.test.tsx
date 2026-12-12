// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider, useLanguage } from "./i18n";

function LanguageControl() {
  const { language, setLanguage } = useLanguage();
  return <button onClick={() => setLanguage("ja")}>{language}</button>;
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

it("can open and change language if the saved preference is temporarily unreadable", () => {
  localStorage.setItem("hint-language", "zh");
  vi.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => { throw Error("Unavailable"); });
  render(<LanguageProvider><LanguageControl /></LanguageProvider>);
  expect(localStorage.getItem("hint-language")).toBe("zh");
  fireEvent.click(screen.getByRole("button", { name: "en" }));
  expect(document.documentElement.lang).toBe("ja");
  expect(localStorage.getItem("hint-language")).toBe("ja");
});

it("keeps the page usable when storage is blocked for the whole visit", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw Error("Denied"); });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw Error("Denied"); });
  render(<LanguageProvider><LanguageControl /></LanguageProvider>);
  fireEvent.click(screen.getByRole("button", { name: "en" }));
  expect(screen.getByRole("button", { name: "ja" })).toBeTruthy();
  expect(document.documentElement.lang).toBe("ja");
});
