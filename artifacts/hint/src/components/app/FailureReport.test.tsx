// @vitest-environment jsdom
import { stubCurrentApi } from "../../test/currentApi";
import { StrictMode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sendAmbientChatMessage } from "@workspace/api-client-react";
import { LanguageProvider } from "../../lib/i18n";
import { apiFetch, configureApiClient } from "../../lib/api";
import { setServiceConsent } from "../../lib/serviceConsent";
import { startIdentityCoordination } from "../../lib/identity";
import { failureScreen, startFailureReport } from "../../lib/mobile/failureReport";
import { LetterClose } from "../../modules/me/components/Postscript";
import { RouteLoader } from "../../product/RouteLoader";
import { CrashReportPrompt } from "./CrashReportPrompt";

const native = vi.hoisted(() => ({
  takeCrash: vi.fn(async () => ({ crashed: false })),
  copyReport: vi.fn(async (_options: { language: string }) => {}),
  record: vi.fn(async (_options: { code: string }) => {}),
  setScreen: vi.fn(async (_options: { screen: string }) => {}),
}));
vi.mock("@capacitor/core", () => ({ registerPlugin: () => native }));
vi.mock("../../lib/deviceSession", () => ({
  getDeviceSessionToken: async () => "private-token", invalidateDeviceSession: vi.fn(),
}));

const privateText = "Ada 2000-03-04 private question, voice, journal, reading, CODE-1234, https://private.test";
const fetcher = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal("Capacitor", { getPlatform: () => "ios" });
  stubCurrentApi(fetcher);
  localStorage.setItem("hint_anon_id", "private-owner");
  localStorage.setItem("hint_tester_invite_v1", "CODE-1234");
  localStorage.setItem("hint_journal_draft_v1:private-owner", privateText);
});
afterEach(() => {
  cleanup();
  startIdentityCoordination()();
  localStorage.clear();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function settings() {
  return <LanguageProvider>
    <RouteLoader route="/profile/settings">
      <LetterClose storageStatus="local" onOpenStorage={() => {}} onOpenServices={() => {}} />
    </RouteLoader>
  </LanguageProvider>;
}

it.each([
  ["en", "Copy report", "Hint closed unexpectedly last time. Copy a report?"],
  ["zh", "复制报告", "上次 Hint 意外关闭了。要复制一份报告吗？"],
  ["es", "Copiar informe", "Hint se cerró de forma inesperada la última vez. ¿Quieres copiar un informe?"],
  ["ja", "レポートをコピー", "前回、Hintが予期せず終了しました。レポートをコピーしますか？"],
  ["ko", "보고서 복사", "지난번에 Hint가 예기치 않게 종료됐어요. 보고서를 복사할까요?"],
])("offers a local copy in Help and after a crash in %s", async (language, name, prompt) => {
  localStorage.setItem("hint-language", language);
  const view = render(settings());
  expect(native.setScreen.mock.calls).toEqual([[{ screen: "settings" }]]);
  expect(native.copyReport).not.toHaveBeenCalled();
  const help = within(screen.getByRole("navigation"));
  fireEvent.click(help.getByRole("button", { name }));
  await waitFor(() => expect(help.getByRole("status").textContent).toBeTruthy());
  view.unmount();

  native.takeCrash.mockResolvedValueOnce({ crashed: true });
  const launch = <StrictMode><LanguageProvider><CrashReportPrompt /></LanguageProvider></StrictMode>;
  const first = render(launch);
  const promptView = await screen.findByRole("dialog", { name: prompt });
  expect(native.copyReport).toHaveBeenCalledTimes(1);
  fireEvent.click(within(promptView).getByRole("button", { name }));
  await waitFor(() => expect(within(promptView).queryByRole("button", { name })).toBeNull());
  expect(native.copyReport.mock.calls).toEqual([[{ language }], [{ language }]]);
  expect(native.takeCrash).toHaveBeenCalledTimes(1);
  first.unmount();
  render(launch);
  await waitFor(() => expect(native.takeCrash).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
});

it("lets a tester decline without touching the clipboard or sending anything", async () => {
  native.takeCrash.mockResolvedValueOnce({ crashed: true });
  render(<LanguageProvider><CrashReportPrompt /></LanguageProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Not now" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(native.copyReport).not.toHaveBeenCalled();
  expect(fetcher).not.toHaveBeenCalled();
});

it("keeps a failed copy private and lets the tester retry", async () => {
  native.copyReport.mockRejectedValueOnce(Error(privateText));
  render(settings());
  const button = screen.getByRole("button", { name: "Copy report" });
  fireEvent.click(button);
  await screen.findByText("Couldn’t copy the report. Please try again.");
  expect(document.body.textContent).not.toContain(privateText);
  fireEvent.click(button);
  await screen.findByText(/Report copied/);
  expect(fetcher).not.toHaveBeenCalled();
});

it("sends fixed identifiers only, even for exceptions, rejected promises and private URLs", () => {
  startFailureReport();
  startFailureReport();
  const view = render(<LanguageProvider><RouteLoader route="/readings/private-id?tester=CODE-1234"><p>{privateText}</p></RouteLoader></LanguageProvider>);
  window.dispatchEvent(new ErrorEvent("error", { message: privateText, filename: "https://private.test" }));
  view.rerender(<LanguageProvider><RouteLoader route="/compatibility/invite/private-token"><p>{privateText}</p></RouteLoader></LanguageProvider>);
  window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: Error(privateText) }));
  expect(native.setScreen.mock.calls).toEqual([[{ screen: "letter" }], [{ screen: "compatibility" }]]);
  expect(native.record.mock.calls).toEqual([[{ code: "APP_ERROR" }], [{ code: "PROMISE_ERROR" }]]);
  expect(failureScreen("/tarot/secret")).toBe("tarot");
  expect(failureScreen("/ask?question=secret")).toBe("ask");
  expect(failureScreen("/unknown/secret")).toBe("other");
  expect(failureScreen("__proto__")).toBe("other");
  expect(fetcher).not.toHaveBeenCalled();
});

it("keeps direct and generated API errors out of the report while preserving caller responses", async () => {
  configureApiClient();
  setServiceConsent(true);
  fetcher.mockResolvedValueOnce(Response.json({ code: privateText }, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ message: privateText }, { status: 429 }))
    .mockRejectedValueOnce(new TypeError(privateText));
  const response = await apiFetch("/api/history?anonId=private-owner");
  expect(await response.json()).toEqual({ code: privateText });
  await expect(sendAmbientChatMessage({ followUp: privateText, messages: [] })).rejects.toMatchObject({ status: 429 });
  await expect(apiFetch("/api/profile")).rejects.toThrow(privateText);
  const controller = new AbortController();
  controller.abort();
  await expect(apiFetch("/api/profile", { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
  expect(native.record.mock.calls).toEqual([
    [{ code: "SERVER_ERROR" }], [{ code: "RATE_LIMITED" }], [{ code: "REQUEST_FAILED" }],
  ]);
  expect(fetcher).toHaveBeenCalledTimes(3);
});

it("attributes a room that fails on first render to the opening screen", () => {
  const output = vi.spyOn(console, "error").mockImplementation(() => {});
  function BrokenRoom(): never { throw Error(privateText); }
  try {
    render(<LanguageProvider><RouteLoader route="/readings/private-id"><BrokenRoom /></RouteLoader></LanguageProvider>);
    expect(native.setScreen.mock.calls).toEqual([[{ screen: "letter" }]]);
    expect(native.record.mock.calls).toEqual([[{ code: "ROOM_ERROR" }]]);
    expect(native.setScreen).toHaveBeenCalledBefore(native.record);
  } finally { output.mockRestore(); }
});

it("keeps a missing bridge from interrupting the next launch", async () => {
  native.takeCrash.mockRejectedValueOnce(Error(privateText));
  render(<LanguageProvider><CrashReportPrompt /></LanguageProvider>);
  await waitFor(() => expect(native.takeCrash).toHaveBeenCalledOnce());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(native.copyReport).not.toHaveBeenCalled();
  expect(fetcher).not.toHaveBeenCalled();
});
