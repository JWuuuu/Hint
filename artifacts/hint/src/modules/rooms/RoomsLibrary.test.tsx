// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { LanguageProvider } from "../../lib/i18n";
import { RoomsLibrary } from "./RoomsLibrary";

afterEach(() => { cleanup(); localStorage.clear(); });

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
