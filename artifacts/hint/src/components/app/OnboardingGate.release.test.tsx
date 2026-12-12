// @vitest-environment jsdom
// The welcome steps as they ship: the made-up email sign-in is left out.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { OnboardingGate } from "./OnboardingGate";
import { onboardingIsComplete } from "./onboardingState";

type GuideFrame = (frame: { state: { clock: number; reducedMotion: boolean } }) => void;
const guide = vi.hoisted(() => ({ enabled: false, frame: null as GuideFrame | null }));
const warm = vi.hoisted(() => ({ tester: vi.fn(), room: vi.fn() }));
vi.mock("../../product/roomPreload", () => ({ testerGate: { warm: warm.tester }, preloadRoom: warm.room }));
const mocks = vi.hoisted(() => ({ saveLocalAccount: vi.fn(), saveProfile: vi.fn(), navigate: vi.fn() }));
vi.mock("wouter", () => ({ useLocation: () => ["/app", mocks.navigate] }));
vi.mock("../../lib/auth", () => ({ useLocalAccount: () => null, saveLocalAccount: mocks.saveLocalAccount }));
vi.mock("../../lib/useProfile", () => ({ useProfile: () => ({ anonId: "isolated", profile: null, saveProfile: mocks.saveProfile, isSaving: false }) }));
vi.mock("../../lib/i18n", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "en" }) }));
vi.mock("../../lib/LocalizedText", () => ({ translateText: (text: string) => text, LocalizedText: ({ text }: { text: string }) => <>{text}</> }));
vi.mock("./LocalProfileSwitcher", () => ({ LocalProfileSwitcher: () => null }));
vi.mock("../mascot/HintGuide", () => ({
  HintGuideSlot: ({ fallback }: { fallback?: ReactNode }) => <>{fallback}</>,
  useHintGuideEnabled: () => guide.enabled, useHintGuideGesture: () => undefined, useHintGuideFrames: (frame: GuideFrame) => { guide.frame = frame; },
}));
vi.mock("../mascot/HintOnboarding", () => ({ HintOnboardingBackdrop: () => null, HintOnboardingWelcome: ({ onContinue, onSkip }: { onContinue: () => void; onSkip: () => void }) => (
  <><button onClick={onContinue}>Begin</button><button onClick={onSkip}>Skip intro</button></>
), onboardingGuideContext: () => "onboarding" }));

beforeEach(() => {
  guide.enabled = false; guide.frame = null;
  localStorage.clear(); sessionStorage.clear(); window.history.replaceState({}, "", "/app");
  vi.stubEnv("VITE_HINT_SHOW_PROFILE_ACCESS", undefined);
  mocks.saveProfile.mockReset().mockResolvedValue({}); mocks.saveLocalAccount.mockReset(); mocks.navigate.mockReset();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllEnvs(); });

function enterProfile() {
  render(<OnboardingGate><p>Inside Hint</p></OnboardingGate>);
  fireEvent.click(screen.getByTestId("button-start-onboarding"));
  fireEvent.change(screen.getByTestId("onboarding-name"), { target: { value: "Robin Example" } });
  fireEvent.change(screen.getByTestId("onboarding-birth-month"), { target: { value: "04" } });
  fireEvent.change(screen.getByTestId("onboarding-birth-day"), { target: { value: "09" } });
  fireEvent.change(screen.getByTestId("onboarding-birth-year"), { target: { value: "1990" } });
}

it("enters Hint after a valid profile without collecting an intention or account", async () => {
  enterProfile();
  expect(screen.queryByRole("progressbar")).toBeNull();
  fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
  await screen.findByText("Inside Hint");
  expect(screen.queryByTestId("onboarding-flow")).toBeNull();
  expect(screen.queryByTestId("onboarding-email")).toBeNull();
  expect(mocks.saveLocalAccount).not.toHaveBeenCalled();
  expect(onboardingIsComplete()).toBe(true);
  expect(localStorage.getItem("hint_onboarding_preferences_v1")).toBeNull();
});

it("leaves the profile editable after a failed save and finishes on retry", async () => {
  mocks.saveProfile.mockRejectedValueOnce(new Error("offline"));
  enterProfile();
  fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
  expect((await screen.findByRole("alert")).textContent).toContain("could not be saved");
  expect((screen.getByTestId("onboarding-name") as HTMLInputElement).value).toBe("Robin Example");
  expect(onboardingIsComplete()).toBe(false);
  fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
  await screen.findByText("Inside Hint");
  expect(onboardingIsComplete()).toBe(true);
});

it("keeps the email step and back navigation in the sign-in preview", async () => {
  vi.stubEnv("VITE_HINT_SHOW_PROFILE_ACCESS", "1");
  enterProfile();
  fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
  await screen.findByTestId("onboarding-email");
  expect(screen.getByRole("progressbar").getAttribute("aria-valuemax")).toBe("2");
  expect(screen.queryByText("Inside Hint")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "common.back" }));
  expect((screen.getByTestId("onboarding-name") as HTMLInputElement).value).toBe("Robin Example");
});

it("clears February 29 when switching to a non-leap year and keeps the other fields", async () => {
  enterProfile();
  const day = screen.getByTestId("onboarding-birth-day") as HTMLSelectElement;
  const year = screen.getByTestId("onboarding-birth-year");
  expect(day.options.length).toBe(31); // April plus the placeholder.
  fireEvent.change(year, { target: { value: "2000" } });
  fireEvent.change(screen.getByTestId("onboarding-birth-month"), { target: { value: "02" } });
  fireEvent.change(day, { target: { value: "29" } });
  expect(day.value).toBe("29");
  for (const value of ["", "2", "20", "200", "２０００"]) {
    fireEvent.change(year, { target: { value } });
    expect(day.value).toBe("29");
  }
  expect((year as HTMLInputElement).value).toBe("2000");
  fireEvent.change(year, { target: { value: "1900" } });
  expect(day.options.length).toBe(29);
  expect(day.value).toBe("");
  expect(screen.getByRole("alert").textContent).toContain("day");
  fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
  expect(document.activeElement).toBe(day);
  expect(mocks.saveProfile).not.toHaveBeenCalled();
  fireEvent.change(day, { target: { value: "28" } });
  fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
  await screen.findByText("Inside Hint");
  expect(mocks.saveProfile).toHaveBeenCalledWith(expect.objectContaining({ name: "Robin Example", birthDate: "1900-02-28" }));
});

it.each([["name", 120], ["birthplace", 200]] as const)("enforces the API limit on %s even for prefilled values", async (field, limit) => {
  enterProfile();
  const input = screen.getByTestId("onboarding-" + field) as HTMLInputElement;
  expect(input.maxLength).toBe(limit);
  fireEvent.change(input, { target: { value: "a".repeat(limit + 1) } });
  fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
  expect(screen.getByRole("alert").textContent).toContain(String(limit));
  expect(document.activeElement).toBe(input);
  expect(mocks.saveProfile).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: "a".repeat(limit) } });
  fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
  await screen.findByText("Inside Hint");
});

it("shows the profile when guide frames stop during the transition", () => {
  vi.useFakeTimers();
  guide.enabled = true;
  render(<OnboardingGate>Inside Hint</OnboardingGate>);
  guide.frame?.({ state: { clock: 4, reducedMotion: false } });
  fireEvent.click(screen.getByText("Begin"));
  const root = screen.getByTestId("onboarding-flow");
  expect(root.classList.contains("hint-guide-form-arrival")).toBe(true);
  act(() => vi.advanceTimersByTime(1000));
  expect(root.classList.contains("hint-guide-form-arrival")).toBe(false);
  expect(screen.queryByText("Begin")).toBeNull();
  expect(screen.getByTestId("onboarding-name")).toBeTruthy();
});

it("skips the animation immediately without bypassing the access choice", () => {
  guide.enabled = true;
  render(<OnboardingGate accessStep={(profile, explore) => <><button onClick={explore}>Explore first</button>{profile}</>}>Inside Hint</OnboardingGate>);
  guide.frame?.({ state: { clock: 0.3, reducedMotion: false } });
  fireEvent.click(screen.getByText("Skip intro"));
  expect(screen.queryByText("Begin")).toBeNull();
  expect(screen.getByTestId("onboarding-flow").classList.contains("hint-guide-form-arrival")).toBe(false);
  fireEvent.click(screen.getByText("Explore first"));
  expect(screen.getByText("Inside Hint")).toBeTruthy();
  expect(mocks.saveProfile).not.toHaveBeenCalled();
});


it("focuses the year for incomplete or out-of-range typed years", () => {
  enterProfile();
  const year = screen.getByTestId("onboarding-birth-year") as HTMLInputElement;
  expect(year.inputMode).toBe("numeric");
  for (const value of ["199", "1899"]) {
    fireEvent.change(year, { target: { value } });
    fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
    expect(document.activeElement).toBe(year);
    expect(screen.getByRole("alert").textContent).toContain("1900");
    expect(mocks.saveProfile).not.toHaveBeenCalled();
  }
});

it("keeps the filled form open if the phone ignores the completion flag", async () => {
  enterProfile();
  const write = Storage.prototype.setItem;
  const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (key !== "hint_onboarding_complete_v3") write.call(this, key, value);
  });
  await act(async () => { fireEvent.click(screen.getByTestId("button-save-onboarding-profile")); });
  expect(screen.queryByText("Inside Hint")).toBeNull();
  expect(screen.getByRole("alert").textContent).toBe("quality.accountSaveFailed");
  expect(screen.getByTestId("onboarding-name")).toHaveProperty("value", "Robin Example");
  expect(mocks.navigate).not.toHaveBeenCalled();
  blocked.mockRestore();
  fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
  await screen.findByText("Inside Hint");
});

it("lets the keyboard submit the profile and ignores repeated submissions while saving", async () => {
  const save = Promise.withResolvers<void>();
  mocks.saveProfile.mockReturnValueOnce(save.promise);
  enterProfile();
  const form = (screen.getByTestId("onboarding-name") as HTMLInputElement).form;
  expect(form).not.toBeNull();
  fireEvent.submit(form!);
  fireEvent.submit(form!);
  expect(mocks.saveProfile).toHaveBeenCalledOnce();
  await act(async () => save.resolve());
  expect(screen.getByText("Inside Hint")).toBeTruthy();
});

it("warms only the code form during the opening and waits for the next step to prepare Today", () => {
  vi.useFakeTimers();
  warm.tester.mockClear();
  warm.room.mockClear();
  guide.enabled = true;
  render(<OnboardingGate>Inside Hint</OnboardingGate>);
  expect(warm.tester).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(3000); });
  expect(warm.tester).toHaveBeenCalledOnce();
  expect(warm.room).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Skip intro"));
  act(() => { vi.advanceTimersByTime(3000); });
  expect(warm.room.mock.calls).toEqual([["/app"]]);
  expect(screen.queryByText("Inside Hint")).toBeNull();
});

it("probes once on first native welcome while keeping Begin usable on a cold host", async () => {
  vi.stubGlobal("Capacitor", { isNativePlatform: () => true });
  vi.stubEnv("VITE_API_BASE_URL", "https://first-run.hint.test");
  const fetcher = vi.fn().mockResolvedValue(Response.json({ status: "unavailable" }, { status: 503 }));
  vi.stubGlobal("fetch", fetcher);
  try {
    const view = render(<OnboardingGate>Inside Hint</OnboardingGate>);
    expect((await screen.findByText(/may be waking up/)).getAttribute("role")).toBe("status");
    expect(fetcher).toHaveBeenCalledWith("https://first-run.hint.test/api/readyz",
      expect.objectContaining({ method: "GET", credentials: "omit", referrerPolicy: "no-referrer" }));
    fireEvent.click(screen.getByTestId("button-start-onboarding"));
    fireEvent.click(screen.getByRole("button", { name: "common.back" }));
    view.unmount();
    localStorage.setItem("hint_onboarding_complete_v3", "1");
    render(<OnboardingGate>Inside Hint</OnboardingGate>);
    expect(screen.getByText("Inside Hint")).toBeTruthy();
    expect(fetcher).toHaveBeenCalledOnce();
  } finally { vi.unstubAllGlobals(); }
});

it("confirms the chosen local birthday and keeps a future date warning beside the year", async () => {
  enterProfile();
  expect(screen.getByRole("status").textContent).toBe("April 9, 1990");
  const year = screen.getByTestId("onboarding-birth-year");
  fireEvent.change(year, { target: { value: String(new Date().getFullYear() + 1) } });
  fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
  expect(document.activeElement).toBe(year);
  expect(year.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByRole("alert").id).toBe(year.getAttribute("aria-describedby"));
  expect(screen.getByRole("alert").textContent).toContain("future");
  expect(mocks.saveProfile).not.toHaveBeenCalled();
  fireEvent.change(year, { target: { value: "１９９０" } });
  expect(screen.queryByRole("alert")).toBeNull();
  expect(year.hasAttribute("aria-invalid")).toBe(false);
  fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
  await screen.findByText("Inside Hint");
  expect(mocks.saveProfile).toHaveBeenCalledWith(expect.objectContaining({ birthDate: "1990-04-09" }));
});
