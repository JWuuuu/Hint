// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "../../lib/i18n";
import { RoomsLibrary } from "./RoomsLibrary";

afterEach(() => { vi.unstubAllEnvs(); cleanup(); localStorage.clear(); });

it.each([["en", "Dreams", "Preview"], ["zh", "梦境", "预览"]])("keeps Dreams behind the preview filter in %s", (language, title, badge) => {
  localStorage.setItem("hint-language", language);
  const { container } = render(<LanguageProvider><RoomsLibrary /></LanguageProvider>);
  const dream = () => container.querySelector('a[href="/app/dream"]');
  const toggle = screen.getByRole("checkbox");
  expect(dream()).toBeNull();
  expect(container.querySelector('a[href="/app/tarot"]')).not.toBeNull();
  fireEvent.click(toggle);
  expect(dream()?.textContent).toContain(badge);
  fireEvent.change(container.querySelector('input:not([type="checkbox"])')!, { target: { value: title } });
  expect(dream()?.textContent).toContain(title);
  fireEvent.click(toggle);
  expect(dream()).toBeNull();
});

it("finds Spanish titles without accents and respects the preview filter", () => {
  localStorage.setItem("hint-language", "es");
  render(<LanguageProvider><RoomsLibrary /></LanguageProvider>);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "meditacion" } });
  expect(screen.queryByText("Meditación")).toBeNull();
  fireEvent.click(screen.getByRole("checkbox"));
  expect(screen.getByText("Meditación")).toBeTruthy();
});

it("matches extra spaces in a room name without exposing closed rooms", () => {
  const { container } = render(<LanguageProvider><RoomsLibrary /></LanguageProvider>);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "  animal   TAROT " } });
  expect(container.querySelector('a[href="/app/animal-tarot"]')).toBeTruthy();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("checkbox"));
  expect(container.querySelector('a[href="/app/collection"]')).toBeNull();
  expect(container.querySelector('a[href="/app/personalities"]')).toBeNull();
});

it("only offers categories with destinations and recovers when previews are turned off", () => {
  render(<LanguageProvider><RoomsLibrary /></LanguageProvider>);
  const toggle = screen.getByRole("checkbox");
  const growth = () => screen.queryByRole("button", { name: "Growth" });
  expect(growth()).toBeNull();
  fireEvent.click(toggle);
  fireEvent.click(growth()!);
  fireEvent.click(toggle);
  expect(growth()).toBeNull();
  expect(document.querySelector('a[href="/app/daily"]')).toBeTruthy();
});

it("finds a live room by its English name after switching languages and resets preview mode", () => {
  localStorage.setItem("hint-language", "zh");
  render(<LanguageProvider><RoomsLibrary /></LanguageProvider>);
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "Animal Tarot" } });
  expect(document.querySelector('a[href="/app/animal-tarot"]')).toBeTruthy();
  const toggle = screen.getByRole("checkbox");
  fireEvent.click(toggle);
  fireEvent.change(search, { target: { value: "zzzzzzzz" } });
  fireEvent.click(document.querySelector(".hint-rooms-empty button")!);
  expect(toggle).toHaveProperty("checked", false);
  expect(search).toHaveProperty("value", "");
  expect(document.activeElement).toBe(search);
});

it.each(["en", "zh", "es", "ja", "ko"])("only lists rooms available in the mobile build in %s", language => {
  vi.stubEnv("MODE", "mobile");
  localStorage.setItem("hint-language", language);
  const { container } = render(<LanguageProvider><RoomsLibrary /></LanguageProvider>);
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(container.querySelector('a[href="/app/tarot"]')).toBeTruthy();
  expect(container.querySelector('a[href="/app/collection"], a[href="/app/personalities"], a[href="/app/dream"]')).toBeNull();
  expect(container.textContent).not.toMatch(/preview|预览|vista previa|プレビュー|미리보기|coming soon/i);
});
