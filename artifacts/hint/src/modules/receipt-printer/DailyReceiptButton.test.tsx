// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "../../lib/i18n";
import { getAnonId } from "../../lib/identity";
import { getDailyReport } from "../home/data/dailyReport";
import { DailyReceiptButton } from "./DailyReceiptButton";
import type { ReceiptSource } from "./ReceiptShareDialog";

vi.mock("./receiptPrinterPictures", () => ({ warmReceiptPrinterPictures: () => () => {} }));
vi.mock("./ReceiptShareDialog", () => ({
  ReceiptShareDialog: ({ source }: { source: ReceiptSource }) =>
    <div role="dialog">{source.kind === "daily" && source.report.date}</div>,
}));
afterEach(() => { cleanup(); localStorage.clear(); });

it("keeps the tapped letter and share button in place while the printer loads", async () => {
  const report = getDailyReport({ anonId: getAnonId(), language: "en" });
  const date = report.date;
  render(<LanguageProvider><DailyReceiptButton report={report} compact /></LanguageProvider>);
  const button = screen.getByRole("button", { name: "Share receipt" });
  fireEvent.click(button);
  report.date = "2099-01-01";
  expect(screen.getByRole("button")).toBe(button);
  expect((await screen.findByRole("dialog")).textContent).toBe(date);
});
