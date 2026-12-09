// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("../../../lib/i18n", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
const { TarotMessageActions } = await import("./TarotMessageActions");
const playback = { id: null, status: "idle", play: vi.fn(), stop: vi.fn() } as never;
afterEach(cleanup);

it("offers Share receipt beside Copy and Listen on the reading", () => {
  const share = vi.fn();
  render(<TarotMessageActions id="initial-reading" text="A reading." playback={playback} beforePlay={() => undefined} onShareReceipt={share} />);
  const names = screen.getAllByRole("button").map(button => button.getAttribute("aria-label"));
  expect(names).toEqual(["tarot.chatVoice.copy", "tarot.chatVoice.readAloud", "tarot.flow.chat.shareReceipt"]);
  fireEvent.click(screen.getByRole("button", { name: "tarot.flow.chat.shareReceipt" }));
  expect(share).toHaveBeenCalledTimes(1);
});

it("waits for the reading to be saved before it can be shared", () => {
  render(<TarotMessageActions id="initial-reading" text="A reading." playback={playback} beforePlay={() => undefined} onShareReceipt={() => undefined} shareReceiptDisabled />);
  expect((screen.getByRole("button", { name: "tarot.flow.chat.shareReceipt" }) as HTMLButtonElement).disabled).toBe(true);
});

it("keeps follow-up replies to Copy and Listen", () => {
  render(<TarotMessageActions id="reply-1" text="A reply." playback={playback} beforePlay={() => undefined} />);
  expect(screen.getAllByRole("button")).toHaveLength(2);
});
