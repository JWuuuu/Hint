// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ProductRouter } from "./ProductRouter";

vi.mock("../lib/i18n", () => ({ useLanguage: () => ({ language: "en", t: (key: string) => key }) }));
vi.mock("../lib/LocalizedText", () => ({ LocalizedText: ({ text }: { text: string }) => <>{text}</> }));
vi.mock("../modules/auth", () => ({ LoginView: () => <p>Sign-in preview</p> }));
vi.mock("../modules/me", () => ({ MeView: ({ section }: { section?: string }) => <p>{section === "settings" ? "Settings page" : "Profile page"}</p> }));

afterEach(() => { cleanup(); vi.unstubAllEnvs(); window.history.replaceState(null, "", "/"); });

for (const address of ["/app/login", "/app/signup", "/app/login?mode=login"]) {
  it(`sends ${address} to Profile while the sign-in preview is left out`, async () => {
    vi.stubEnv("VITE_HINT_SHOW_PROFILE_ACCESS", undefined);
    window.history.replaceState(null, "", address);
    render(<ProductRouter />);
    expect(await screen.findByText("Profile page")).toBeTruthy();
    expect(window.location.pathname).toBe("/app/profile");
    expect(screen.queryByText("Sign-in preview")).toBeNull();
  });
}

it("still opens the sign-in preview in a build that asks for it", async () => {
  vi.stubEnv("VITE_HINT_SHOW_PROFILE_ACCESS", "1");
  window.history.replaceState(null, "", "/app/signup");
  render(<ProductRouter />);
  expect(await screen.findByText("Sign-in preview")).toBeTruthy();
  expect(window.location.pathname).toBe("/app/signup");
});

it("opens Settings as its own page under Profile", async () => {
  window.history.replaceState(null, "", "/app/profile/settings");
  render(<ProductRouter />);
  expect(await screen.findByText("Settings page")).toBeTruthy();
  expect(window.location.pathname).toBe("/app/profile/settings");
});

it("sends the old settings address to the Settings page", async () => {
  window.history.replaceState(null, "", "/app/settings");
  render(<ProductRouter />);
  expect(await screen.findByText("Settings page")).toBeTruthy();
  expect(window.location.pathname).toBe("/app/profile/settings");
});
