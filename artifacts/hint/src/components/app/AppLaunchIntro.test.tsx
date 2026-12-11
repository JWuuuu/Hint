// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { decorationsCovered } from "../../lib/decorationCover";
import { AppLaunchIntro } from "./AppLaunchIntro";

vi.mock("./useSkyDeckPassby", () => ({ useSkyDeckPassby: () => {} }));
afterEach(cleanup);

const intro = (leaving: boolean) => <AppLaunchIntro theme="bright" leaving={leaving} firstLaunch preview={false} variant="cinematic" />;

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
