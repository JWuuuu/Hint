// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Profile } from "@workspace/api-client-react";
import type { HintLanguage } from "../../lib/i18n";
import { MeView } from "./MeView";
import { ME_COPY } from "./meCopy";
import { SERVICE_CONSENT_COPY } from "../../lib/serviceConsentCopy";
import { serviceConsentGranted, setServiceConsent } from "../../lib/serviceConsent";

const state = vi.hoisted(() => ({
  language: "en" as HintLanguage, profile: null as Profile | null,
  storageStatus: "local" as "local" | "unsaved" | "synced",
  save: vi.fn(), deleteHistory: vi.fn(), setPreference: vi.fn(), setTheme: vi.fn(), reduced: false,
  closeInvites: true, invitesPending: false, retries: 0,
}));
vi.mock("../../lib/i18n", async importOriginal => {
  const original = await importOriginal<typeof import("../../lib/i18n")>();
  return { ...original, useLanguage: () => ({ language: state.language, t: (key: string) => original.TRANSLATIONS[state.language][key] ?? key }) };
});
vi.mock("../../lib/useProfile", () => ({ useProfile: () => ({ profile: state.profile, saveProfile: state.save, isSaving: false, storageStatus: state.storageStatus }) }));
vi.mock("../../lib/auth", () => ({ useLocalAccount: () => null }));
vi.mock("../../lib/motionPolicy", () => ({ useMotionPolicy: () => ({ reduced: state.reduced, pageVisible: true }) }));
vi.mock("../../lib/clearHistory", () => ({ deleteHistory: state.deleteHistory }));
vi.mock("../../lib/identity", () => ({ getAnonId: () => "fictional-me-owner" }));
vi.mock("../../lib/preferences", () => ({ HINT_PREFERENCES_UPDATED_EVENT: "hint:preferences-updated", useHintPreferences: () => ({ preferences: { reduceMotion: false, soundAndHaptics: false }, persistence: { preferences: "idle", theme: "idle", pendingTheme: null }, setPreference: state.setPreference }), setHintThemePreference: state.setTheme }));
vi.mock("../../components/LanguageToggle", () => ({ LanguageToggle: () => <button type="button">Language selector</button> }));
vi.mock("../../components/app/LocalProfileSwitcher", () => ({ LocalProfileSwitcher: () => <details><summary>Local profiles</summary></details> }));
vi.mock("../../components/app/DeviceConnectionStatus", () => ({ DeviceConnectionStatus: () => null }));
vi.mock("../../lib/serviceConsentSync", async () => {
  const consent = await import("../../lib/serviceConsent");
  return {
    withdrawServiceConsent: async () => { consent.setServiceConsent(false); state.invitesPending = !state.closeInvites; return state.closeInvites; },
    resumeInviteWithdrawal: async () => { state.retries++; if (state.closeInvites) state.invitesPending = false; return state.invitesPending ? false : true; },
    inviteWithdrawalPending: () => state.invitesPending,
  };
});

beforeEach(() => {
  state.language = "en"; state.profile = null; state.storageStatus = "local"; state.reduced = false;
  state.closeInvites = true; state.invitesPending = false; state.retries = 0;
  window.localStorage.removeItem("hint-theme");
  window.localStorage.removeItem("hint_local_tarot_readings_v1");
  window.localStorage.removeItem("hint_service_consent_v1");
  state.save.mockReset(); state.deleteHistory.mockReset(); state.setPreference.mockReset(); state.setTheme.mockReset();
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllEnvs(); });

const READINGS_KEY = "hint_local_tarot_readings_v1";

it("opens on one sky: an invitation to add birth details, three places, and the way to Settings", () => {
  render(<MeView />);
  expect(screen.getByRole("heading", { level: 1, name: ME_COPY.en.title })).toBeTruthy();
  expect(screen.getByTestId("button-edit-profile").textContent).toBe(ME_COPY.en.addBirth);
  expect(screen.getByText(ME_COPY.en.birthPrompt)).toBeTruthy();
  const places = [...document.querySelectorAll<HTMLAnchorElement>(".me-sky-places a")];
  expect(places.map(place => place.getAttribute("href"))).toEqual(["/app/astrology?tab=chart", "/app/readings", "/app/collection"]);
  expect(places.map(place => place.querySelector("strong")?.textContent)).toEqual([ME_COPY.en.chart, ME_COPY.en.keptHeading, ME_COPY.en.collection]);
  // Nothing kept yet: an invitation, never an empty count.
  expect(places[1]!.textContent).toContain(ME_COPY.en.readingsNone);
  expect(places[2]!.textContent).toContain(ME_COPY.en.collectionDetail);
  expect(screen.queryByText(/\b0 of\b/)).toBeNull();
  expect(screen.queryByText(/See all/)).toBeNull();
  // Each place hangs on its own star, and one thread runs through them.
  expect(document.querySelectorAll(".me-sky-places .me-sky-star")).toHaveLength(3);
  expect(document.querySelector(".me-thread")?.getAttribute("aria-hidden")).toBe("true");
  expect(screen.getByRole("link", { name: ME_COPY.en.settings }).getAttribute("href")).toBe("/app/profile/settings");
  // Settings, your data and help live one step away, and nothing here is a boxed group.
  expect(screen.queryByTestId("button-open-storage")).toBeNull();
  expect(screen.queryByRole("switch")).toBeNull();
  expect(document.querySelector(".me-group, .me-envelope, .me-letter-stack, .me-footer")).toBeNull();
  expect(screen.queryByRole("textbox", { name: /email/i })).toBeNull();
});

it("says how many letters were kept on their star and opens history", () => {
  const card = (cardId: string, name: string, orientation: "upright" | "reversed") => ({ cardId, name, orientation, positionLabel: "Now", keywords: [] });
  const reading = (id: string, question: string, createdAt: string) => ({
    schemaVersion: 2, id, anonId: "fictional-me-owner", source: "tarot", spreadType: "three", spreadLabel: "Three cards", question,
    chatMessages: [], shortAnswer: "A fictional answer", questionMeaning: "", cardMeanings: ["", "", ""],
    cards: [card("the-star", "The Star", "upright"), card("two-of-cups", "Two of Cups", "reversed"), card("page-of-pentacles", "Page of Pentacles", "upright")],
    createdAt,
  });
  window.localStorage.setItem(READINGS_KEY, JSON.stringify([
    reading("older", "An older fictional question?", new Date(Date.now() - 3 * 86400000).toISOString()),
    reading("newer", "What is opening for me?", new Date(Date.now() - 3600000).toISOString()),
  ]));
  render(<MeView />);
  const letters = screen.getByRole("link", { name: new RegExp(ME_COPY.en.keptHeading) });
  expect(letters.getAttribute("href")).toBe("/app/readings");
  expect(letters.textContent).toContain("See all 2");
  expect(screen.queryByText(ME_COPY.en.readingsNone)).toBeNull();
});

it("draws the person from their Sun constellation and never writes the sign under it", () => {
  state.profile = { anonId: "fictional-me-owner", name: "Fictional Reader", birthDate: "1995-05-15", birthTime: "10:20", birthPlace: "Fictional City", createdAt: "2026-01-01" };
  render(<MeView />);
  expect(screen.getByRole("heading", { level: 2, name: "Fictional Reader" })).toBeTruthy();
  expect(document.querySelector(".me-medallion .me-constellation")?.getAttribute("data-sign")).toBe("taurus");
  expect(document.querySelector(".me-sky")?.getAttribute("data-sign")).toBe("taurus");
  expect(screen.queryByText("Taurus")).toBeNull();
  expect(screen.getByText(/^May 15, 1995 at 10:20\sAM$/)).toBeTruthy();
  expect(screen.getByTestId("button-edit-profile").textContent).toBe(ME_COPY.en.edit);
});

for (const language of ["en", "zh", "es", "ja", "ko"] as const) {
  it(`${language} opens Settings as its own page, with the way back to Profile`, () => {
    state.language = language;
    render(<MeView section="settings" />);
    expect(screen.getByRole("heading", { level: 1, name: ME_COPY[language].settings })).toBeTruthy();
    expect(screen.getByRole("link", { name: ME_COPY[language].back }).getAttribute("href")).toBe("/app/profile");
    expect(screen.getByRole("heading", { level: 2, name: ME_COPY[language].preferences })).toBeTruthy();
    // The person and their places stay on Profile.
    expect(document.querySelector(".me-sky")).toBeNull();
    expect(screen.queryByTestId("button-edit-profile")).toBeNull();
  });
}

it("keeps device storage one step away and returns focus when leaving it", () => {
  render(<MeView section="settings" />);
  expect(screen.queryByText(ME_COPY.en.beta)).toBeNull();
  fireEvent.click(screen.getByTestId("button-open-storage"));
  expect(document.activeElement?.id).toBe("me-storage-heading");
  expect(screen.getByText(ME_COPY.en.beta)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: ME_COPY.en.back }));
  expect(document.activeElement).toBe(screen.getByTestId("button-open-storage"));
});

it("leaves the local sign-in preview off the storage page unless a build asks for it", () => {
  vi.stubEnv("VITE_HINT_SHOW_PROFILE_ACCESS", undefined);
  render(<MeView section="settings" />);
  fireEvent.click(screen.getByTestId("button-open-storage"));
  expect(screen.queryByText(ME_COPY.en.account)).toBeNull();
  expect(document.querySelector('a[href*="/app/signup"], a[href*="/app/login"]')).toBeNull();
  // The rest of the storage page stays: local profiles and the note about where things are kept.
  expect(screen.getByText("Local profiles")).toBeTruthy();
  expect(screen.getByText(ME_COPY.en.beta)).toBeTruthy();
  cleanup();

  vi.stubEnv("VITE_HINT_SHOW_PROFILE_ACCESS", "1");
  render(<MeView section="settings" />);
  fireEvent.click(screen.getByTestId("button-open-storage"));
  expect(screen.getByRole("link", { name: ME_COPY.en.create }).getAttribute("href")).toBe("/app/signup");
  expect(screen.getByRole("link", { name: ME_COPY.en.open }).getAttribute("href")).toBe("/app/login?mode=login");
});

it("preserves failed edits and restores focus when the user returns", async () => {
  state.save.mockRejectedValue(new Error("Storage full"));
  render(<MeView />);
  fireEvent.click(screen.getByTestId("button-edit-profile"));
  expect(document.activeElement?.id).toBe("me-edit-heading");
  fireEvent.change(screen.getByTestId("input-name"), { target: { value: "Fictional Reader" } });
  fireEvent.change(screen.getByTestId("input-birthdate"), { target: { value: "2000-02-29" } });
  fireEvent.click(screen.getByTestId("button-save-profile"));
  expect((await screen.findByRole("alert")).textContent).toContain("Could not save");
  expect((screen.getByTestId("input-name") as HTMLInputElement).value).toBe("Fictional Reader");
  expect(screen.queryByTestId("button-edit-profile")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: ME_COPY.en.back }));
  expect(document.activeElement).toBe(screen.getByTestId("button-edit-profile"));
});

it("returns to the personal page only after save succeeds", async () => {
  let finish!: () => void;
  state.save.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
  render(<MeView />);
  fireEvent.click(screen.getByTestId("button-edit-profile"));
  fireEvent.change(screen.getByTestId("input-name"), { target: { value: "Fictional Reader" } });
  fireEvent.change(screen.getByTestId("input-birthdate"), { target: { value: "2000-02-29" } });
  fireEvent.click(screen.getByTestId("button-save-profile"));
  expect(screen.queryByTestId("button-edit-profile")).toBeNull();
  finish();
  await waitFor(() => expect(screen.getByTestId("button-edit-profile")).toBeTruthy());
});

for (const leaveLabel of [ME_COPY.en.back, "Cancel"]) {
  it(`keeps a reopened draft and its focus after an old save completes through ${leaveLabel}`, async () => {
    let finish!: () => void;
    state.save.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
    render(<MeView />);
    fireEvent.click(screen.getByTestId("button-edit-profile"));
    fireEvent.change(screen.getByTestId("input-name"), { target: { value: "First saved name" } });
    fireEvent.change(screen.getByTestId("input-birthdate"), { target: { value: "2000-02-29" } });
    fireEvent.click(screen.getByTestId("button-save-profile"));
    fireEvent.click(screen.getByRole("button", { name: leaveLabel }));
    fireEvent.click(screen.getByTestId("button-edit-profile"));
    const newer = screen.getByTestId("input-name") as HTMLInputElement;
    fireEvent.change(newer, { target: { value: "New unsaved draft" } });
    newer.focus();
    await act(async () => finish());
    expect(screen.queryByTestId("input-name")).toBe(newer);
    expect(newer.value).toBe("New unsaved draft");
    expect(document.activeElement).toBe(newer);
    expect(screen.queryByTestId("button-edit-profile")).toBeNull();
  });
}

it("keeps newer input in the same editor after the submitted revision finishes", async () => {
  let finish!: () => void;
  state.save.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
  render(<MeView />);
  fireEvent.click(screen.getByTestId("button-edit-profile"));
  fireEvent.change(screen.getByTestId("input-name"), { target: { value: "First saved name" } });
  fireEvent.change(screen.getByTestId("input-birthdate"), { target: { value: "2000-02-29" } });
  fireEvent.click(screen.getByTestId("button-save-profile"));
  const newer = screen.getByTestId("input-name") as HTMLInputElement;
  fireEvent.change(newer, { target: { value: "New unsaved draft" } });
  newer.focus();
  await act(async () => finish());
  expect(screen.queryByTestId("input-name")).toBe(newer);
  expect(newer.value).toBe("New unsaved draft");
  expect(document.activeElement).toBe(newer);
  // The retained revision can still be saved normally after the old request settles.
  state.save.mockResolvedValueOnce(undefined);
  fireEvent.click(screen.getByTestId("button-save-profile"));
  await waitFor(() => expect(screen.getByTestId("button-edit-profile")).toBeTruthy());
  expect(state.save.mock.calls[1]?.[0].name).toBe("New unsaved draft");
});

it("does not show an old editor's rejected save in a newly opened draft", async () => {
  let fail!: (error: Error) => void;
  state.save.mockImplementation(() => new Promise<void>((_, reject) => { fail = reject; }));
  render(<MeView />);
  fireEvent.click(screen.getByTestId("button-edit-profile"));
  fireEvent.change(screen.getByTestId("input-name"), { target: { value: "First saved name" } });
  fireEvent.change(screen.getByTestId("input-birthdate"), { target: { value: "2000-02-29" } });
  fireEvent.click(screen.getByTestId("button-save-profile"));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.click(screen.getByTestId("button-edit-profile"));
  const newer = screen.getByTestId("input-name") as HTMLInputElement;
  fireEvent.change(newer, { target: { value: "New unsaved draft" } });
  newer.focus();
  await act(async () => fail(new Error("Storage full")));
  expect(screen.getByTestId("input-name")).toBe(newer);
  expect(newer.value).toBe("New unsaved draft");
  expect(document.activeElement).toBe(newer);
  expect(screen.queryByRole("alert")).toBeNull();
});

for (const language of ["en", "zh", "es", "ja", "ko"] as const) {
  it(`${language} shows actual birth data and unknown time without inventing chart results`, () => {
    state.language = language;
    state.profile = { anonId: "fictional-me-owner", name: "Fictional Reader", birthDate: "2000-02-29", birthTime: null, birthPlace: "Fictional City", createdAt: "2026-01-01" };
    render(<MeView />);
    expect(screen.getByRole("heading", { name: ME_COPY[language].title })).toBeTruthy();
    expect(screen.getByText(ME_COPY[language].unknownTime)).toBeTruthy();
    expect(screen.getByText("Fictional City")).toBeTruthy();
    expect(screen.getByRole("link", { name: new RegExp(ME_COPY[language].chart) }).getAttribute("href")).toBe("/app/astrology?tab=chart");
    for (const status of screen.queryAllByRole("status")) expect(status.textContent).not.toMatch(/undefined|quality\./);
    // No calculated chart: no Sun/Moon/Rising placements are shown. February 29
    // is far from a sign change, so the letter shows the Sun constellation the
    // date alone decides.
    expect(document.querySelector(".me-sky-signs")).toBeNull();
    expect(screen.queryByText(ME_COPY[language].moon)).toBeNull();
    expect(screen.queryByText(ME_COPY[language].rising)).toBeNull();
    expect(document.querySelector(".me-constellation")?.getAttribute("data-sign")).toBe("pisces");
  });
}

it("leaves the constellation unwritten on the days around a sign change until a chart decides", () => {
  for (const birthDate of ["1997-03-20", "1997-03-21", "2001-12-21", "2001-12-22", "2000-01-19"]) {
    state.profile = { anonId: "fictional-me-owner", name: "Fictional Reader", birthDate, birthTime: null, birthPlace: null, createdAt: "2026-01-01" };
    const view = render(<MeView />);
    expect(document.querySelector(".me-constellation")?.hasAttribute("data-sign")).toBe(false);
    expect(screen.getByRole("img", { name: ME_COPY.en.unwrittenSky })).toBeTruthy();
    view.unmount();
  }
  for (const [birthDate, sign] of [["1997-03-22", "aries"], ["1990-08-02", "leo"], ["2001-12-23", "capricorn"]] as const) {
    state.profile = { anonId: "fictional-me-owner", name: "Fictional Reader", birthDate, birthTime: null, birthPlace: null, createdAt: "2026-01-01" };
    const view = render(<MeView />);
    expect(document.querySelector(".me-constellation")?.getAttribute("data-sign")).toBe(sign);
    view.unmount();
  }
});

it("connects appearance and accessible preference controls to the existing settings", () => {
  render(<MeView section="settings" />);
  fireEvent.click(screen.getByRole("button", { name: ME_COPY.en.bright }));
  expect(state.setTheme).toHaveBeenCalledWith("bright");
  fireEvent.click(screen.getByRole("switch", { name: ME_COPY.en.feedback }));
  expect(state.setPreference).toHaveBeenCalledWith("soundAndHaptics", true);
  fireEvent.click(screen.getByRole("switch", { name: /Reduce motion/i }));
  expect(state.setPreference).toHaveBeenCalledWith("reduceMotion", true);
});

it("updates the selected theme when another surface changes the saved preference", () => {
  render(<MeView section="settings" />);
  expect(screen.getByRole("button", { name: ME_COPY.en.dark }).getAttribute("aria-pressed")).toBe("true");
  window.localStorage.setItem("hint-theme", "bright");
  fireEvent(window, new StorageEvent("storage", { key: "hint-theme", newValue: "bright" }));
  expect(screen.getByRole("button", { name: ME_COPY.en.bright }).getAttribute("aria-pressed")).toBe("true");
  window.localStorage.setItem("hint-theme", "dark");
  fireEvent(window, new Event("hint:preferences-updated"));
  expect(screen.getByRole("button", { name: ME_COPY.en.dark }).getAttribute("aria-pressed")).toBe("true");
});

it("asks inside the page before clearing history, then clears once and offers a retry after failure", async () => {
  let fail!: (error: Error) => void;
  state.deleteHistory.mockImplementation(() => new Promise((_, reject) => { fail = reject; }));
  render(<MeView section="settings" />);
  fireEvent.click(screen.getByText(ME_COPY.en.clearLabel));
  fireEvent.click(screen.getByTestId("button-clear-history"));
  // Nothing is deleted by the first tap: the page states what goes and waits for an answer.
  expect(state.deleteHistory).not.toHaveBeenCalled();
  expect(window.confirm).not.toHaveBeenCalled();
  const question = screen.getByRole("group", { name: /Delete your readings/ });
  expect(document.activeElement).toBe(screen.getByRole("button", { name: SERVICE_CONSENT_COPY.en.keepHistory }));
  const confirm = screen.getByTestId("button-confirm-clear-history");
  expect(question.contains(confirm)).toBe(true);
  fireEvent.click(confirm); fireEvent.click(confirm);
  expect(state.deleteHistory).toHaveBeenCalledTimes(1);
  expect(state.deleteHistory).toHaveBeenCalledWith("fictional-me-owner");
  fail(new Error("offline"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  expect((screen.getByTestId("button-clear-history") as HTMLButtonElement).disabled).toBe(false);
});

it("Keep everything closes the question, sends nothing and returns to the row", () => {
  render(<MeView section="settings" />);
  fireEvent.click(screen.getByText(ME_COPY.en.clearLabel));
  fireEvent.click(screen.getByTestId("button-clear-history"));
  fireEvent.click(screen.getByRole("button", { name: SERVICE_CONSENT_COPY.en.keepHistory }));
  expect(state.deleteHistory).not.toHaveBeenCalled();
  expect(screen.queryByTestId("button-confirm-clear-history")).toBeNull();
  expect(document.activeElement).toBe(screen.getByTestId("button-clear-history"));
});

it("shows the sharing choice on the page and opens it with focus on its title", () => {
  render(<MeView section="settings" />);
  const row = screen.getByTestId("button-open-services");
  expect(row.textContent).toContain(SERVICE_CONSENT_COPY.en.label);
  expect(row.querySelector('[role="status"]')?.textContent).toBe(SERVICE_CONSENT_COPY.en.notAllowed);
  fireEvent.click(row);
  expect(document.activeElement?.id).toBe("me-services-heading");
  expect(screen.getByRole("heading", { level: 1, name: SERVICE_CONSENT_COPY.en.label })).toBeTruthy();
  expect(screen.getByText("OpenAI")).toBeTruthy();
  expect(screen.getByText("AstrologyAPI")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: ME_COPY.en.back }));
  expect(document.activeElement).toBe(screen.getByTestId("button-open-services"));
});

it("allows sharing from the page, and withdraws only after the question is answered", () => {
  render(<MeView section="settings" />);
  fireEvent.click(screen.getByTestId("button-open-services"));
  fireEvent.click(screen.getByRole("button", { name: SERVICE_CONSENT_COPY.en.allow }));
  expect(serviceConsentGranted()).toBe(true);
  expect(screen.getByText(/^Allowed on /)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: SERVICE_CONSENT_COPY.en.withdraw }));
  expect(serviceConsentGranted()).toBe(true);
  expect(screen.getByRole("group", { name: SERVICE_CONSENT_COPY.en.withdrawConfirm })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: SERVICE_CONSENT_COPY.en.keep }));
  expect(serviceConsentGranted()).toBe(true);
  expect(document.activeElement).toBe(screen.getByRole("button", { name: SERVICE_CONSENT_COPY.en.withdraw }));

  fireEvent.click(screen.getByRole("button", { name: SERVICE_CONSENT_COPY.en.withdraw }));
  fireEvent.click(screen.getByTestId("button-confirm-withdraw"));
  expect(serviceConsentGranted()).toBe(false);
  expect(screen.getByText(SERVICE_CONSENT_COPY.en.offNote)).toBeTruthy();
  expect(screen.getByRole("button", { name: SERVICE_CONSENT_COPY.en.allow })).toBeTruthy();
});

it("says when open Together invitations could not be closed, and tries again", async () => {
  setServiceConsent(true);
  state.closeInvites = false;
  render(<MeView section="settings" />);
  fireEvent.click(screen.getByTestId("button-open-services"));
  fireEvent.click(screen.getByRole("button", { name: SERVICE_CONSENT_COPY.en.withdraw }));
  fireEvent.click(screen.getByTestId("button-confirm-withdraw"));
  expect(serviceConsentGranted()).toBe(false);
  const note = await screen.findByText(SERVICE_CONSENT_COPY.en.invitesPending);
  expect(note.closest('[role="alert"]')).toBeTruthy();
  state.closeInvites = true;
  fireEvent.click(screen.getByRole("button", { name: SERVICE_CONSENT_COPY.en.invitesRetry }));
  await waitFor(() => expect(screen.queryByText(SERVICE_CONSENT_COPY.en.invitesPending)).toBeNull());
  expect(state.retries).toBe(1);
});

it("shows a withdrawal the server has not confirmed when the page opens again", async () => {
  state.closeInvites = false; state.invitesPending = true;
  render(<MeView section="settings" />);
  fireEvent.click(screen.getByTestId("button-open-services"));
  expect(await screen.findByText(SERVICE_CONSENT_COPY.en.invitesPending)).toBeTruthy();
  expect(screen.getByRole("button", { name: SERVICE_CONSENT_COPY.en.invitesRetry })).toBeTruthy();
});

it("says Allowed on the row once sharing is allowed", () => {
  setServiceConsent(true);
  render(<MeView section="settings" />);
  expect(screen.getByTestId("button-open-services").querySelector('[role="status"]')?.textContent).toBe(SERVICE_CONSENT_COPY.en.allowed);
});

for (const language of ["en", "zh", "es", "ja", "ko"] as const) {
  it(`${language} closes the page with your data, one app row per help page, then the sign-off`, () => {
    state.language = language;
    render(<MeView section="settings" />);
    const footer = document.querySelector(".me-footer")!;
    expect(footer.nextElementSibling).toBeNull();
    // The sign-off is the last line. The P.S. and its inline links are gone.
    expect(footer.lastElementChild?.className).toBe("me-signoff");
    expect(footer.lastElementChild?.textContent).toContain(ME_COPY[language].footer);
    expect(document.querySelector(".me-ps")).toBeNull();
    expect(screen.queryByText(ME_COPY[language].ps)).toBeNull();
    const data = screen.getByRole("heading", { level: 2, name: ME_COPY[language].dataHeading }).closest("section")!;
    expect(data.querySelector('[data-testid="button-open-storage"] [role="status"]')?.getAttribute("data-status")).toBe("local");
    expect(data.querySelector(".me-data-disclosure summary")?.textContent).toContain(ME_COPY[language].clearLabel);
    // The sharing choice sits between where things are kept and clearing them.
    const order = [...data.querySelectorAll('.me-data-rows > :is(button, details)')].map(item => item.getAttribute("data-testid") ?? item.className);
    expect(order).toEqual(["button-open-storage", "button-open-services", "me-data-disclosure"]);
    expect(data.querySelector('[data-testid="button-open-services"] strong')?.textContent).toBe(SERVICE_CONSENT_COPY[language].label);
    expect(data.querySelector('[data-testid="button-open-services"] [role="status"]')?.textContent).toBe(SERVICE_CONSENT_COPY[language].notAllowed);
    expect(screen.getByRole("heading", { level: 2, name: ME_COPY[language].help })).toBeTruthy();
    const help = screen.getByRole("navigation", { name: ME_COPY[language].help });
    const rows = [...help.querySelectorAll<HTMLAnchorElement>("a")];
    // All five help pages keep their public addresses, each as a full settings row.
    expect(rows.map(row => row.getAttribute("href"))).toEqual(["/about", "/contact", "/privacy", "/terms", "/disclaimer"]);
    expect(rows.map(row => row.dataset.helpRow)).toEqual(["about", "contact", "privacy", "terms", "disclaimer"]);
    for (const row of rows) {
      expect(row.classList.contains("me-settings-row")).toBe(true);
      expect(row.querySelector("strong")?.textContent?.trim()).toBeTruthy();
    }
    expect(new Set(rows.map(row => row.textContent)).size).toBe(5);
  });
}

it("labels the motion switch in sentence case", () => {
  render(<MeView section="settings" />);
  expect(screen.getByRole("switch", { name: "Reduce motion" })).toBeTruthy();
});
