// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "../../lib/i18n";
import { decorationsCovered } from "../../lib/decorationCover";
import { AppLaunchIntro } from "./AppLaunchIntro";

vi.mock("./useSkyDeckPassby", () => ({ useSkyDeckPassby: () => {} }));
afterEach(cleanup);

const intro = (leaving: boolean) => <LanguageProvider><AppLaunchIntro theme="bright" leaving={leaving} firstLaunch preview={false} variant="cinematic" onSkip={() => {}} /></LanguageProvider>;

it("keeps Hint and the sky out of sight while the opening plays, and lets them back as it clears", () => {
  expect(decorationsCovered()).toBe(false);
  const view = render(intro(false));
  expect(decorationsCovered()).toBe(true);
  view.rerender(intro(true));
  expect(decorationsCovered()).toBe(false);
  view.rerender(intro(false));
  expect(decorationsCovered()).toBe(true);
  view.unmount();
  expect(decorationsCovered()).toBe(false);
});

it("offers Skip from the first frame of the alternate opening", () => {
  const skip = vi.fn();
  const view = render(<LanguageProvider><AppLaunchIntro theme="dark" leaving={false} firstLaunch preview variant="cinematic" onSkip={skip} /></LanguageProvider>);
  fireEvent.click(view.getByRole("button", { name: "Skip intro" }));
  expect(skip).toHaveBeenCalledOnce();
});
