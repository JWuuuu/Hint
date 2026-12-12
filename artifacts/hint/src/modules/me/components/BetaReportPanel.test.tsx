// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { BetaReportPanel } from "./BetaReportPanel";
import { readBetaReport, recordBetaEvent } from "../../../lib/betaReport";
vi.mock("../../../lib/i18n", () => ({ useLanguage: () => ({ language: "en" }) }));
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("requires separate actions to enable, review and copy the report, and erases it on withdrawal", async () => {
  vi.stubEnv("VITE_HINT_BETA_REPORT", "1");
  localStorage.setItem("hint_anon_id", "real-profile");
  const writeText = vi.fn();
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  render(<BetaReportPanel />);
  const toggle = screen.getByRole("checkbox");
  expect(screen.queryByText("Review report")).toBeNull();
  fireEvent.click(toggle);
  recordBetaEvent("daily_open");
  fireEvent.click(screen.getByText("Review report"));
  const preview = (screen.getByRole("textbox") as HTMLTextAreaElement).value;
  expect(preview).not.toContain("real-profile");
  expect(JSON.parse(preview).exported).toBe(new Date().toISOString().slice(0, 10));
  expect(writeText).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Copy report"));
  await screen.findByText("Copied");
  expect(writeText).toHaveBeenCalledWith(preview);
  fireEvent.click(toggle);
  expect(readBetaReport()).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});

it.each(["changed profile", "withdrawn"])("clears the reviewed report before copying if %s", reason => {
  vi.stubEnv("VITE_HINT_BETA_REPORT", "1");
  localStorage.setItem("hint_anon_id", "first");
  const writeText = vi.fn();
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  render(<BetaReportPanel />);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByText("Review report"));
  if (reason === "changed profile") localStorage.setItem("hint_anon_id", "second");
  else localStorage.removeItem("hint_beta_report_v1:first");
  fireEvent.click(screen.getByText("Copy report"));
  expect(writeText).not.toHaveBeenCalled();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
});
