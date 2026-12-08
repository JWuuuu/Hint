// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MeView } from "./MeView";
import { HELP_DESTINATIONS, clearHelpOpened, clearHelpReturn, helpReturnTarget, noteHelpLeft, openedFromApp } from "./helpReturn";

// Your space and its five help rows are real; profile, storage and preferences are fictional stand-ins.
vi.mock("../../lib/i18n", async importOriginal => {
  const original = await importOriginal<typeof import("../../lib/i18n")>();
  return { ...original, useLanguage: () => ({ language: "en" as const, t: (key: string) => original.TRANSLATIONS.en[key] ?? key }) };
});
vi.mock("../../lib/useProfile", () => ({ useProfile: () => ({ profile: null, saveProfile: vi.fn(), isSaving: false, storageStatus: "local" }) }));
vi.mock("../../lib/auth", () => ({ useLocalAccount: () => null }));
vi.mock("../../lib/motionPolicy", () => ({ useMotionPolicy: () => ({ reduced: true, pageVisible: true }) }));
vi.mock("../../lib/clearHistory", () => ({ deleteHistory: vi.fn() }));
vi.mock("../../lib/identity", () => ({ getAnonId: () => "fictional-help-owner" }));
vi.mock("../../lib/preferences", () => ({ HINT_PREFERENCES_UPDATED_EVENT: "hint:preferences-updated", useHintPreferences: () => ({ preferences: { reduceMotion: true, soundAndHaptics: false }, persistence: { preferences: "idle", theme: "idle", pendingTheme: null }, setPreference: vi.fn() }), setHintThemePreference: vi.fn() }));
vi.mock("../../components/LanguageToggle", () => ({ LanguageToggle: () => <button type="button">Language selector</button> }));

const row = (id: string) => document.querySelector<HTMLAnchorElement>(`[data-help-row="${id}"]`)!;
const frames = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

beforeEach(() => { clearHelpOpened(); clearHelpReturn(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

for (const id of HELP_DESTINATIONS) {
  it(`returns to the ${id} row after that help page is left`, async () => {
    noteHelpLeft(id);
    render(<MeView section="settings" />);
    await waitFor(() => expect(document.activeElement).toBe(row(id)));
    // Read once: a later visit to Your space starts at the top again.
    expect(helpReturnTarget()).toBeNull();
  });
}

it("leaves focus alone on an ordinary visit", async () => {
  render(<MeView section="settings" />);
  await frames();
  expect(document.activeElement).toBe(document.body);
});

it("ignores a help visit that ended a while ago", async () => {
  const now = Date.now();
  vi.spyOn(Date, "now").mockReturnValue(now - 60_000);
  noteHelpLeft("terms");
  vi.mocked(Date.now).mockReturnValue(now);
  render(<MeView section="settings" />);
  await frames();
  expect(document.activeElement).toBe(document.body);
});

it("notes which help page a row opens, so that page can place focus on its title", () => {
  render(<MeView section="settings" />);
  fireEvent.click(row("privacy"));
  expect(openedFromApp("privacy")).toBe(true);
  expect(openedFromApp("terms")).toBe(false);
});

it("does not take focus from the editor when a help visit is still fresh", async () => {
  noteHelpLeft("about");
  const view = render(<MeView />);
  fireEvent.click(view.getByTestId("button-edit-profile"));
  expect(document.activeElement?.id).toBe("me-edit-heading");
  await frames();
  expect(document.activeElement?.id).toBe("me-edit-heading");
});
