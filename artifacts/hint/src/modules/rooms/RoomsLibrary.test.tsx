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
