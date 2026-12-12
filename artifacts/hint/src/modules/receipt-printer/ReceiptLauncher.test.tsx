// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "../../lib/i18n";
import { getAnonId } from "../../lib/identity";
import { getDailyReport } from "../home/data/dailyReport";
import { DailyReceiptButton } from "./DailyReceiptButton";
import type { ReceiptSource } from "./ReceiptShareDialog";

const imports = vi.hoisted(() => ({ printer: vi.fn() }));
vi.mock("../../lib/preload", async original => {
  const { preloadable } = await original<typeof import("../../lib/preload")>();
  return { preloadable: () => preloadable(imports.printer), afterPaint: () => () => {} };
});
vi.mock("./receiptPrinterPictures", () => ({ warmReceiptPrinterPictures: () => () => {} }));

function ReceiptShareDialog({ source }: { source: ReceiptSource }) {
  return <div role="dialog">{source.kind === "daily" && source.report.date}</div>;
}
function mount() {
  const report = getDailyReport({ anonId: getAnonId(), language: "en" });
  render(<LanguageProvider><DailyReceiptButton report={report} compact /></LanguageProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Share receipt" }));
  return report;
}
afterEach(() => { cleanup(); localStorage.clear(); });

it("allows retry without dropping the page and discards a letter cleared during the retry", async () => {
  let finish!: (module: { ReceiptShareDialog: typeof ReceiptShareDialog }) => void;
  imports.printer.mockRejectedValueOnce(Error("Import failed")).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const owner = getAnonId();
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(imports.printer).toHaveBeenCalledTimes(2);
  localStorage.setItem("hint_history_clear_version_v1:" + owner, "cleared");
  await act(async () => finish({ ReceiptShareDialog }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});
