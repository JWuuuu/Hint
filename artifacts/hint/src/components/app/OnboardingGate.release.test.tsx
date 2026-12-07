// @vitest-environment jsdom
// The welcome steps as they ship: the made-up email sign-in is left out.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

async function reachIntention() {
  render(<OnboardingGate><p>Inside Hint</p></OnboardingGate>);
  fireEvent.click(screen.getByTestId("button-start-onboarding"));
  fireEvent.change(screen.getByTestId("onboarding-name"), { target: { value: "Robin Example" } });
  fireEvent.change(screen.getByTestId("onboarding-birth-month"), { target: { value: "04" } });
  fireEvent.change(screen.getByTestId("onboarding-birth-day"), { target: { value: "09" } });
  fireEvent.change(screen.getByTestId("onboarding-birth-year"), { target: { value: "1990" } });
  fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
  fireEvent.click(await screen.findByTestId("onboarding-focus-self"));
}

it("enters Hint after the intention step without asking for an email or a code", async () => {
  await reachIntention();
  fireEvent.click(screen.getByTestId("button-save-onboarding-focus"));
  await waitFor(() => expect(screen.getByText("Inside Hint")).toBeTruthy());
  expect(screen.queryByTestId("onboarding-flow")).toBeNull();
  expect(screen.queryByTestId("onboarding-email")).toBeNull();
  expect(mocks.saveLocalAccount).not.toHaveBeenCalled();
  expect(onboardingIsComplete()).toBe(true);
  expect(JSON.parse(localStorage.getItem("hint_onboarding_preferences_v1")!)).toEqual({ focus: "self" });
});

it("counts two steps after the welcome, not three", async () => {
  await reachIntention();
  const progress = screen.getByRole("group", { name: "quality.onboardingStep" });
  expect(progress.children).toHaveLength(2);
});

it("still needs an intention before it finishes", async () => {
  render(<OnboardingGate><p>Inside Hint</p></OnboardingGate>);
  fireEvent.click(screen.getByTestId("button-start-onboarding"));
  fireEvent.change(screen.getByTestId("onboarding-name"), { target: { value: "Robin Example" } });
  fireEvent.change(screen.getByTestId("onboarding-birth-month"), { target: { value: "04" } });
  fireEvent.change(screen.getByTestId("onboarding-birth-day"), { target: { value: "09" } });
  fireEvent.change(screen.getByTestId("onboarding-birth-year"), { target: { value: "1990" } });
  fireEvent.click(screen.getByTestId("button-save-onboarding-profile"));
  fireEvent.click(await screen.findByTestId("button-save-onboarding-focus"));
  expect(screen.getByRole("alert").textContent).toBe("Choose one area to begin with.");
  expect(screen.queryByText("Inside Hint")).toBeNull();
  expect(onboardingIsComplete()).toBe(false);
});

it("keeps the email step in a build that includes the sign-in preview", async () => {
  vi.stubEnv("VITE_HINT_SHOW_PROFILE_ACCESS", "1");
  await reachIntention();
  fireEvent.click(screen.getByTestId("button-save-onboarding-focus"));
  expect(screen.getByTestId("onboarding-email")).toBeTruthy();
  expect(screen.queryByText("Inside Hint")).toBeNull();
});
