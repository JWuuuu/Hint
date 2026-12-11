// @vitest-environment jsdom
// The welcome steps as they ship: the made-up email sign-in is left out.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { OnboardingGate } from "./OnboardingGate";
import { onboardingIsComplete } from "./onboardingState";

const mocks = vi.hoisted(() => ({ saveLocalAccount: vi.fn(), saveProfile: vi.fn(), navigate: vi.fn() }));
vi.mock("wouter", () => ({ useLocation: () => ["/app", mocks.navigate] }));
vi.mock("../../lib/auth", () => ({ useLocalAccount: () => null, saveLocalAccount: mocks.saveLocalAccount }));
vi.mock("../../lib/useProfile", () => ({ useProfile: () => ({ anonId: "isolated", profile: null, saveProfile: mocks.saveProfile, isSaving: false }) }));
vi.mock("../../lib/i18n", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "en" }) }));
vi.mock("../../lib/LocalizedText", () => ({ translateText: (text: string) => text, LocalizedText: ({ text }: { text: string }) => <>{text}</> }));
vi.mock("./LocalProfileSwitcher", () => ({ LocalProfileSwitcher: () => null }));
vi.mock("../mascot/HintGuide", () => ({
  HintGuideSlot: ({ fallback }: { fallback?: ReactNode }) => <>{fallback}</>,
  useHintGuideEnabled: () => false, useHintGuideGesture: () => undefined, useHintGuideFrames: () => {},
}));
vi.mock("../mascot/HintOnboarding", () => ({ HintOnboardingBackdrop: () => null, HintOnboardingWelcome: () => null, onboardingGuideContext: () => "onboarding" }));

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); window.history.replaceState({}, "", "/app");
  vi.stubEnv("VITE_HINT_SHOW_PROFILE_ACCESS", undefined);
  mocks.saveProfile.mockReset().mockResolvedValue({}); mocks.saveLocalAccount.mockReset(); mocks.navigate.mockReset();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllEnvs(); });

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
  expect(screen.getByRole("progressbar").getAttribute("aria-valuemax")).toBe("1");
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
