// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider, LANGUAGE_OPTIONS } from "../../../lib/i18n";
import { ME_COPY } from "../meCopy";
import { AppVersion } from "./AppVersion";

const getInfo = vi.hoisted(() => vi.fn());
vi.mock("@capacitor/app", () => ({ App: { getInfo } }));
vi.mock("../../../lib/mobile/runtime", () => ({ isNativeShell: () => true }));

afterEach(() => { cleanup(); localStorage.clear(); getInfo.mockReset(); });

it.each(LANGUAGE_OPTIONS)("shows the installed version and build in $code", async ({ code }) => {
  localStorage.setItem("hint-language", code);
  getInfo.mockResolvedValue({ version: "2.3.4", build: "157" });
  render(<LanguageProvider><AppVersion /></LanguageProvider>);
  const label = ME_COPY[code].version.replace("{version}", "2.3.4").replace("{build}", "157");
  expect(await screen.findByText(label)).toBeTruthy();
});

it("doesn't give support an invented version if the native call fails", async () => {
  getInfo.mockRejectedValue(new Error("No native metadata"));
  const { container } = render(<LanguageProvider><AppVersion /></LanguageProvider>);
  await waitFor(() => expect(getInfo).toHaveBeenCalledOnce());
  expect(container.textContent).toBe("");
});
