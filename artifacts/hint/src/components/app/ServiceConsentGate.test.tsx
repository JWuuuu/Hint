// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { useLocation } from "wouter";
import { LanguageProvider } from "../../lib/i18n";
import { serviceConsentGranted, setServiceConsent } from "../../lib/serviceConsent";
import { SERVICE_CONSENT_COPY } from "../../lib/serviceConsentCopy";
import { ServiceConsentGate } from "./ServiceConsentGate";

const copy = SERVICE_CONSENT_COPY.en;

function Page() {
  const [location, navigate] = useLocation();
  return <><p>App page {location}</p><button type="button" onClick={() => navigate("/app/daily")}>Go to Daily</button></>;
}
const mount = (address = "/app") => {
  window.history.replaceState(null, "", address);
  return render(<LanguageProvider><ServiceConsentGate><Page /></ServiceConsentGate></LanguageProvider>);
};

beforeEach(() => { window.localStorage.clear(); });
afterEach(() => { cleanup(); setServiceConsent(false); window.localStorage.clear(); window.history.replaceState(null, "", "/"); });

it("asks before the app opens, naming both services and what they receive", () => {
  mount();
  expect(screen.getByRole("heading", { level: 1, name: copy.title })).toBeTruthy();
  expect(screen.queryByText(/App page/)).toBeNull();
  expect(screen.getByText(/OpenAI/)).toBeTruthy();
  expect(screen.getByText(/AstrologyAPI/)).toBeTruthy();
  expect(screen.getByText(copy.item1)).toBeTruthy();
  expect(screen.getByText(copy.item2)).toBeTruthy();
  expect(document.querySelector('a[href="/privacy"]')).toBeTruthy();
  expect(document.querySelector('a[href="/terms"]')).toBeTruthy();
});

it("puts focus on the question so a screen reader starts there", () => {
  mount();
  expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: copy.title }));
});

it("opens the app after agreeing and remembers the choice", () => {
  mount("/app/tarot");
  fireEvent.click(screen.getByRole("button", { name: copy.agree }));
  expect(screen.getByText("App page /app/tarot")).toBeTruthy();
  expect(serviceConsentGranted()).toBe(true);
});

it("does not ask someone who already agreed", () => {
  setServiceConsent(true);
  mount();
  expect(screen.getByText("App page /app")).toBeTruthy();
  expect(screen.queryByRole("heading", { name: copy.title })).toBeNull();
});

it("Not now opens Profile without permission, and asks again anywhere else", () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: copy.notNow }));
  expect(screen.getByText("App page /app/profile")).toBeTruthy();
  expect(serviceConsentGranted()).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Go to Daily" }));
  expect(screen.queryByText(/App page/)).toBeNull();
  expect(screen.getByRole("heading", { level: 1, name: copy.title })).toBeTruthy();
});

it("asks again as soon as permission is withdrawn", () => {
  setServiceConsent(true);
  mount("/app/daily");
  expect(screen.getByText("App page /app/daily")).toBeTruthy();
  act(() => { setServiceConsent(false); });
  expect(screen.queryByText(/App page/)).toBeNull();
  expect(screen.getByRole("heading", { level: 1, name: copy.title })).toBeTruthy();
});
