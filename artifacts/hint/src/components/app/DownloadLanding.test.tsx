// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "../../lib/i18n";
import { hintStoreUrl } from "../../lib/publicUrls";
import { DOWNLOAD_COPY, DownloadLanding } from "./DownloadLanding";

afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

const mount = () => render(<LanguageProvider><DownloadLanding /></LanguageProvider>);

it("says Hint is in private testing while there is no public listing", () => {
  vi.stubEnv("VITE_HINT_APP_STORE_URL", undefined);
  mount();
  expect(screen.getByRole("heading", { level: 1, name: DOWNLOAD_COPY.en.title })).toBeTruthy();
  expect(screen.getByText(DOWNLOAD_COPY.en.testing)).toBeTruthy();
  expect(screen.queryByRole("link", { name: DOWNLOAD_COPY.en.get })).toBeNull();
  expect(screen.getByRole("link", { name: DOWNLOAD_COPY.en.privacy }).getAttribute("href")).toBe("/privacy");
  expect(screen.getByRole("link", { name: DOWNLOAD_COPY.en.terms }).getAttribute("href")).toBe("/terms");
});

it("offers the listing once one is configured", () => {
  vi.stubEnv("VITE_HINT_APP_STORE_URL", "https://apps.apple.com/us/app/my-daily-hint/id1234567890");
  mount();
  expect(screen.getByRole("link", { name: DOWNLOAD_COPY.en.get }).getAttribute("href")).toBe("https://apps.apple.com/us/app/my-daily-hint/id1234567890");
  expect(screen.queryByText(DOWNLOAD_COPY.en.testing)).toBeNull();
});

it("accepts only Apple's own addresses as the listing", () => {
  for (const [value, expected] of [
    ["https://apps.apple.com/app/id1", "https://apps.apple.com/app/id1"],
    ["https://testflight.apple.com/join/AbCdEf", "https://testflight.apple.com/join/AbCdEf"],
    ["http://apps.apple.com/app/id1", null],
    ["https://apps.apple.com.example.org/app/id1", null],
    ["https://user:pw@apps.apple.com/app/id1", null],
    ["javascript:alert(1)", null],
    ["not a url", null],
    ["", null],
  ] as const) {
    vi.stubEnv("VITE_HINT_APP_STORE_URL", value);
    expect(hintStoreUrl(), value).toBe(expected);
  }
});

it("has every line in all five languages", () => {
  const keys = Object.keys(DOWNLOAD_COPY.en).sort();
  for (const [language, copy] of Object.entries(DOWNLOAD_COPY)) {
    expect(Object.keys(copy).sort(), language).toEqual(keys);
    for (const value of Object.values(copy)) expect(value.trim().length, language).toBeGreaterThan(0);
  }
});

it("ships an association file that opens invitations and the download link in the app", () => {
  const file = JSON.parse(readFileSync(resolve(__dirname, "../../../public/.well-known/apple-app-site-association"), "utf8"));
  const [detail] = file.applinks.details;
  expect(file.applinks.details).toHaveLength(1);
  expect(detail.appIDs).toHaveLength(1);
  expect(detail.appIDs[0]).toMatch(/^[A-Z0-9]{10}\.com\.mydailyhint\.app$/);
  expect(detail.components).toEqual([{ "/": "/app/compatibility/invite/*" }, { "/": "/download" }]);
  const hosting = JSON.parse(readFileSync(resolve(__dirname, "../../../../../vercel.json"), "utf8"));
  expect(hosting.headers).toContainEqual({ source: "/.well-known/apple-app-site-association", headers: [{ key: "Content-Type", value: "application/json" }] });
});
