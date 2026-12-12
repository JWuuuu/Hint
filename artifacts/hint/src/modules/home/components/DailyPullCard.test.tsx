// @vitest-environment jsdom
import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DailyPullCard } from "./DailyPullCard";

const state = vi.hoisted(() => ({ load: vi.fn(), reveal: vi.fn(), save: vi.fn() }));
vi.mock("../../../lib/dailyReceipts", () => ({
  getOrCreateDailyReceipt: state.load, openDailyReceipt: state.reveal,
  parseServerDailyKey: (day: string) => new Date(day + "T12:00:00"),
}));
vi.mock("../../../lib/i18n", async original => ({ ...await original<typeof import("../../../lib/i18n")>(), useLanguage: () => ({ language: "en", t: (key: string) => key }) }));
vi.mock("../../readings/localDailyReadings", () => ({ saveLocalDailyReading: state.save }));
vi.mock("../../ask/useAskHintChat", () => ({ useAskHintChat: () => ({ messages: [] }) }));
vi.mock("../../hold/chat/components/FollowUpInput", () => ({ FollowUpInput: () => null }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("keeps the card sealed after a failed reveal and saves only the confirmed draw on retry", async () => {
  const sealed = { dailyKey: "2026-12-11", assignedCardId: "17-star", openedAt: null };
  const late = Promise.withResolvers<typeof sealed>();
  state.load.mockReturnValueOnce(late.promise);
  state.reveal.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({
    ...sealed, openedAt: "2026-12-11T18:00:00Z", historyExcluded: false,
  });
  state.save.mockReturnValue({ id: "daily-2026-12-11" });
  render(<DailyPullCard />);
  const card = screen.getByRole("button", { name: "dailyPull.revealAria" });
  fireEvent.click(card);
  await screen.findByRole("alert");
  expect(state.save).not.toHaveBeenCalled();
  fireEvent.click(card);
  fireEvent.click(card);
  await screen.findByRole("button", { name: /dailyPull.revealedAriaPrefix/ });
  expect(state.reveal).toHaveBeenCalledTimes(2);
  expect(state.save).toHaveBeenCalledWith(expect.objectContaining({ cardId: "17-star" }), new Date("2026-12-11T12:00:00"));
  await act(async () => late.resolve(sealed));
  expect(screen.getByRole("button", { name: /dailyPull.revealedAriaPrefix/ })).toBeTruthy();
});

it("strict-mode remounts keep the assignment sealed until an explicit tap", async () => {
  const sealed = { dailyKey: "2026-12-11", assignedCardId: "17-star", openedAt: null };
  state.load.mockResolvedValue(sealed);
  state.reveal.mockResolvedValue({ ...sealed, openedAt: "2026-12-11T18:00:00Z" });
  await act(async () => { render(<StrictMode><DailyPullCard /></StrictMode>); });
  expect(state.reveal).not.toHaveBeenCalled();
  expect(state.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "dailyPull.revealAria" }));
  await screen.findByRole("button", { name: /dailyPull.revealedAriaPrefix/ });
  expect(state.reveal).toHaveBeenCalledOnce();
  expect(state.save).toHaveBeenCalledOnce();
});
