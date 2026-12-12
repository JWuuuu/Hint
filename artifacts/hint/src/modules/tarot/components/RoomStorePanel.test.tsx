// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useRoomStore } from "../logic/useRoomStore";
import { BACKGROUND_STYLES, GARDEN_STYLES } from "../logic/roomBackgrounds";
import { RoomStorePanel } from "./RoomStorePanel";

const fixture = vi.hoisted(() => ({
  status: vi.fn(), purchase: vi.fn(), restore: vi.fn(), remove: vi.fn(), available: true, update: () => {},
}));
vi.mock("../../../lib/mobile/runtime", () => ({ getMobilePlatform: () => "ios" }));
vi.mock("../../../lib/i18n", () => ({ useLanguage: () => ({ language: "en", t: (text: string) => text }) }));
vi.mock("@capacitor/core", () => ({
  Capacitor: { isPluginAvailable: () => fixture.available },
  registerPlugin: () => ({
    status: fixture.status, purchase: fixture.purchase, restore: fixture.restore,
    addListener: async (_event: string, callback: () => void) => {
      fixture.update = callback;
      return { remove: fixture.remove };
    },
  }),
}));
const locked = { available: true, owned: false, price: "$1.99", state: "ready" };
const unlocked = { ...locked, owned: true };

function Store() {
  const store = useRoomStore();
  return <><RoomStorePanel store={store} />{store.product?.owned && <p>Owned</p>}</>;
}
beforeEach(() => {
  fixture.status.mockReset().mockResolvedValue(locked);
  fixture.purchase.mockReset(); fixture.restore.mockReset(); fixture.available = true;
  fixture.remove.mockResolvedValue(undefined);
});
afterEach(cleanup);

it("keeps seven free backgrounds and hides sales outside a test build", async () => {
  fixture.available = false;
  await act(async () => { render(<Store />); });
  expect(screen.queryByText("Night Garden")).toBeNull();
  expect(fixture.status).not.toHaveBeenCalled();
  expect(BACKGROUND_STYLES).toHaveLength(7);
  expect(GARDEN_STYLES.map(item => item.id)).toEqual(["wisteria", "lotus"]);
});

it.each(["pending", "cancelled"])("does not unlock for a %s transaction", async state => {
  fixture.purchase.mockResolvedValue({ ...locked, state });
  render(<Store />);
  fireEvent.click(await screen.findByRole("button", { name: /\$1.99/ }));
  await screen.findByRole("status");
  expect(screen.queryByText("Owned")).toBeNull();
  fixture.status.mockResolvedValue(unlocked);
  act(() => fixture.update());
  await screen.findByText("Owned");
  fixture.status.mockResolvedValue(locked);
  act(() => fixture.update());
  await screen.findByText("Night Garden");
  expect(screen.queryByText("Owned")).toBeNull();
});

it("accepts one verified purchase and ignores a second tap", async () => {
  let finish!: (payload: typeof unlocked) => void;
  fixture.purchase.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  render(<Store />);
  const buy = await screen.findByRole("button", { name: /\$1.99/ });
  fireEvent.click(buy); fireEvent.click(buy);
  expect(fixture.purchase).toHaveBeenCalledOnce();
  await act(async () => finish(unlocked));
  expect(screen.getByText("Owned")).toBeTruthy();
});

it("only restores on request and never unlocks an empty or failed restore", async () => {
  fixture.restore.mockRejectedValueOnce(new Error("Store unavailable")).mockResolvedValueOnce(locked).mockResolvedValueOnce(unlocked);
  render(<Store />);
  const restore = await screen.findByRole("button", { name: "Restore purchases" });
  expect(fixture.restore).not.toHaveBeenCalled();
  fireEvent.click(restore); await screen.findByText(/Could not confirm/);
  fireEvent.click(restore); await screen.findByText("No purchase found");
  fireEvent.click(restore); await waitFor(() => expect(screen.getByText("Owned")).toBeTruthy());
  expect(fixture.purchase).not.toHaveBeenCalled();
});

it("keeps a verified unlock during a lookup failure and honors the next revocation", async () => {
  fixture.status.mockResolvedValueOnce(unlocked).mockRejectedValueOnce(Error("offline")).mockResolvedValue(locked);
  render(<Store />);
  await screen.findByText("Owned");
  await act(async () => fixture.update());
  expect(screen.getByText("Owned")).toBeTruthy();
  act(() => fixture.update());
  await screen.findByText("Night Garden");
  expect(screen.queryByText("Owned")).toBeNull();
});

it("counts a simulated purchase once even with repeated entitlement notifications", async () => {
  vi.stubEnv("VITE_HINT_BETA_REPORT", "1");
  const { setBetaReport, readBetaReport } = await import("../../../lib/betaReport");
  localStorage.setItem("hint_anon_id", "test");
  try {
    setBetaReport(true);
    fixture.purchase.mockResolvedValue(unlocked);
    render(<Store />);
    fireEvent.click(await screen.findByRole("button", { name: /\$1.99/ }));
    await screen.findByText("Owned");
    fixture.status.mockResolvedValue(unlocked);
    await act(async () => { fixture.update(); fixture.update(); });
    expect(Object.values(readBetaReport()!.days)[0]).toEqual({ active: 1, offer_view: 1, buy_tap: 1, test_purchase: 1 });
  } finally {
    localStorage.clear();
    vi.unstubAllEnvs();
  }
});

it("counts a pending purchase only after the verified entitlement arrives", async () => {
  vi.stubEnv("VITE_HINT_BETA_REPORT", "1");
  const { setBetaReport, readBetaReport } = await import("../../../lib/betaReport");
  localStorage.setItem("hint_anon_id", "test");
  try {
    setBetaReport(true);
    fixture.purchase.mockResolvedValue({ ...locked, state: "pending" });
    render(<Store />);
    fireEvent.click(await screen.findByRole("button", { name: /\$1.99/ }));
    await screen.findByText("Waiting for approval");
    expect(Object.values(readBetaReport()!.days)[0]?.test_purchase).toBeUndefined();
    fixture.status.mockResolvedValue(unlocked);
    await act(async () => fixture.update());
    await act(async () => fixture.update());
    expect(Object.values(readBetaReport()!.days)[0]?.test_purchase).toBe(1);
  } finally {
    localStorage.clear();
    vi.unstubAllEnvs();
  }
});

it.each(["cancelled", "pending", "unknown"])("rejects inconsistent ownership for %s", async state => {
  fixture.purchase.mockResolvedValue({ ...unlocked, state });
  render(<Store />);
  fireEvent.click(await screen.findByRole("button", { name: /\$1.99/ }));
  await act(async () => {});
  expect(screen.queryByText("Owned")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("Could not confirm");
  expect(fixture.purchase).toHaveBeenCalledOnce();
});

it("does not treat a malformed price response as a revocation", async () => {
  fixture.status.mockResolvedValueOnce(unlocked).mockResolvedValueOnce({ ...locked, price: "   " });
  render(<Store />);
  await screen.findByText("Owned");
  await act(async () => fixture.update());
  expect(screen.getByText("Owned")).toBeTruthy();
});

it("an empty restore cannot make a pending order available for a second purchase", async () => {
  fixture.purchase.mockResolvedValue({ ...locked, state: "pending" });
  fixture.restore.mockResolvedValue(locked);
  render(<Store />);
  const buy = await screen.findByRole("button", { name: /\$1.99/ });
  fireEvent.click(buy);
  await screen.findByText("Waiting for approval");
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Restore purchases" })); });
  fireEvent.click(buy);
  expect(fixture.purchase).toHaveBeenCalledOnce();
  expect(screen.getByText("Waiting for approval")).toBeTruthy();
  fixture.status.mockResolvedValue(unlocked);
  await act(async () => fixture.update());
  expect(screen.getByText("Owned")).toBeTruthy();
});

it("keeps restore available when the catalog fails, without guessing a price", async () => {
  fixture.status.mockResolvedValue({ ...locked, price: "", catalogUnavailable: true });
  fixture.restore.mockResolvedValue({ ...unlocked, price: "" });
  render(<Store />);
  fireEvent.click(await screen.findByRole("button", { name: "Restore purchases" }));
  await screen.findByText("Owned");
  expect(fixture.purchase).not.toHaveBeenCalled();
});

it("recovers from a failed price lookup without reopening the room", async () => {
  fixture.status.mockResolvedValueOnce({ ...locked, price: "", catalogUnavailable: true });
  render(<Store />);
  fireEvent.click(await screen.findByRole("button", { name: "Check price again" }));
  await screen.findByRole("button", { name: /\$1.99/ });
  expect(fixture.purchase).not.toHaveBeenCalled();
});

it("removes access even when the catalog is unavailable after revocation", async () => {
  fixture.status.mockResolvedValueOnce(unlocked)
    .mockResolvedValueOnce({ ...locked, price: "", catalogUnavailable: true });
  render(<Store />);
  await screen.findByText("Owned");
  await act(async () => fixture.update());
  expect(screen.queryByText("Owned")).toBeNull();
  expect(screen.queryByText(/\$1.99/)).toBeNull();
});

it("does not count an existing entitlement discovered during checkout as an order", async () => {
  vi.stubEnv("VITE_HINT_BETA_REPORT", "1");
  const { setBetaReport, readBetaReport } = await import("../../../lib/betaReport");
  localStorage.setItem("hint_anon_id", "test");
  try {
    setBetaReport(true);
    fixture.purchase.mockResolvedValue({ ...unlocked, alreadyOwned: true, price: "" });
    render(<Store />);
    fireEvent.click(await screen.findByRole("button", { name: /\$1.99/ }));
    await screen.findByText("Owned");
    expect(Object.values(readBetaReport()!.days)[0]?.test_purchase).toBeUndefined();
  } finally {
    localStorage.clear();
    vi.unstubAllEnvs();
  }
});

it.each([["Yes", "price_yes"], ["No", "price_no"], ["Unsure", "price_unsure"]])(
  "saves the optional %s answer once, without selling or unlocking anything", async (answer, event) => {
    vi.stubEnv("VITE_HINT_BETA_REPORT", "1");
    vi.stubEnv("VITE_HINT_PRICE_STUDY", "1");
    fixture.available = false;
    const { setBetaReport, readBetaReport } = await import("../../../lib/betaReport");
    localStorage.setItem("hint_anon_id", "price-test");
    try {
      render(<Store />);
      expect(screen.queryByText("Night Garden")).toBeNull();
      cleanup();
      setBetaReport(true);
      render(<Store />);
      expect(screen.getByText(/All readings and six backgrounds stay free/)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: answer }));
      expect(screen.getByRole("status").textContent).toMatch(/saved on this device/);
      expect(screen.queryByText("Owned")).toBeNull();
      expect(fixture.purchase).not.toHaveBeenCalled();
      cleanup();
      render(<Store />);
      expect(screen.queryByText("Night Garden")).toBeNull();
      expect(Object.values(readBetaReport()!.days)[0]).toEqual({ active: 1, price_view: 1, [event]: 1 });
    } finally {
      localStorage.clear();
      vi.unstubAllEnvs();
    }
  },
);

it("does not save a stale answer under a second profile or claim success on a full phone", async () => {
  vi.stubEnv("VITE_HINT_BETA_REPORT", "1");
  vi.stubEnv("VITE_HINT_PRICE_STUDY", "1");
  fixture.available = false;
  const { setBetaReport, readBetaReport } = await import("../../../lib/betaReport");
  try {
    localStorage.setItem("hint_anon_id", "first");
    setBetaReport(true);
    render(<Store />);
    const yes = screen.getByRole("button", { name: "Yes" });
    const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {});
    fireEvent.click(yes);
    expect(screen.getByRole("status").textContent).toMatch(/Could not save/);
    blocked.mockRestore();
    localStorage.setItem("hint_anon_id", "second");
    setBetaReport(true);
    fireEvent.click(yes);
    expect(Object.values(readBetaReport()!.days)[0]).toEqual({ active: 1 });
  } finally {
    vi.restoreAllMocks();
    localStorage.clear();
    vi.unstubAllEnvs();
  }
});

it.each(["pending", "immediate"])("keeps a %s purchase out of a different tester's report", async mode => {
  vi.stubEnv("VITE_HINT_BETA_REPORT", "1");
  const { setBetaReport, readBetaReport } = await import("../../../lib/betaReport");
  try {
    localStorage.setItem("hint_anon_id", "owner");
    setBetaReport(true);
    let finish!: (payload: typeof unlocked) => void;
    fixture.purchase.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    render(<Store />);
    fireEvent.click(await screen.findByRole("button", { name: /\$1.99/ }));
    if (mode === "pending") await act(async () => finish({ ...locked, state: "pending" }));
    localStorage.setItem("hint_anon_id", "new-owner");
    setBetaReport(true);
    fixture.status.mockResolvedValue(unlocked);
    await act(async () => mode === "pending" ? fixture.update() : finish(unlocked));
    expect(screen.getByText("Owned")).toBeTruthy();
    expect(Object.values(readBetaReport()!.days)[0]).toEqual({ active: 1 });
  } finally {
    localStorage.clear();
    vi.unstubAllEnvs();
  }
});

it("blocks a repeat request after leaving and reopening the store", async () => {
  fixture.purchase.mockResolvedValue({ ...locked, state: "pending" });
  fixture.restore.mockResolvedValue(locked);
  const first = render(<Store />);
  fireEvent.click(await screen.findByRole("button", { name: /\$1.99/ }));
  await screen.findByText("Waiting for approval");
  first.unmount();

  render(<Store />);
  const buy = await screen.findByRole("button", { name: /\$1.99/ });
  fireEvent.click(buy);
  expect(fixture.purchase).toHaveBeenCalledOnce();
  await act(async () => { fireEvent.click(screen.getByText("Restore purchases")); });
  expect(screen.getByText("Waiting for approval")).toBeTruthy();
  fixture.status.mockResolvedValue(unlocked);
  await act(async () => fixture.update());
  expect(screen.getByText("Owned")).toBeTruthy();
  fixture.status.mockResolvedValue(locked);
  await act(async () => fixture.update());
  expect(screen.queryByText("Waiting for approval")).toBeNull();
});

it("uses the native pending marker after a cold start and releases it only on confirmation", async () => {
  fixture.status.mockResolvedValueOnce({ ...locked, approvalPending: true })
    .mockRejectedValueOnce(Error("offline")).mockResolvedValue({ ...locked, approvalPending: false });
  render(<Store />);
  const buy = await screen.findByRole("button", { name: /\$1.99/ });
  expect(screen.getAllByRole("img", { name: "Locked" })).toHaveLength(2);
  expect(buy.hasAttribute("disabled")).toBe(true);
  await act(async () => fixture.update());
  expect(screen.getByText("Waiting for approval")).toBeTruthy();
  expect(screen.queryByText("Owned")).toBeNull();
  await act(async () => fixture.update());
  expect(screen.getByRole("button", { name: /\$1.99/ }).hasAttribute("disabled")).toBe(false);
  expect(fixture.purchase).not.toHaveBeenCalled();
});

it.each([{ approvalPending: true }, { approvalPending: "false" }, { price: null }, { alreadyOwned: "yes" }])(
  "does not unlock on an invalid native response %o", async fields => {
    fixture.purchase.mockResolvedValue({ ...unlocked, ...fields });
    render(<Store />);
    fireEvent.click(await screen.findByRole("button", { name: /\$1.99/ }));
    await act(async () => {});
    expect(screen.queryByText("Owned")).toBeNull();
    expect(screen.getByText(/Could not confirm/)).toBeTruthy();
  },
);

it("rechecks an order that becomes pending after the purchase screen has closed", async () => {
  const order = Promise.withResolvers<typeof locked>();
  fixture.purchase.mockReturnValueOnce(order.promise);
  const first = render(<Store />);
  fireEvent.click(await screen.findByRole("button", { name: /\$1.99/ }));
  first.unmount();

  render(<Store />);
  await screen.findByRole("button", { name: /\$1.99/ });
  fixture.status.mockResolvedValue({ ...locked, approvalPending: true, catalogUnavailable: true, price: "" });
  await act(async () => {
    order.resolve({ ...locked, state: "pending" });
    fixture.update();
  });
  expect(screen.getByText("Waiting for approval")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /\$1.99/ })).toBeNull();
  fixture.status.mockResolvedValue({ ...locked, approvalPending: true });
  await act(async () => { fireEvent.click(screen.getByText("Check price again")); });
  fireEvent.click(screen.getByRole("button", { name: /\$1.99/ }));
  expect(fixture.purchase).toHaveBeenCalledOnce();
  fixture.restore.mockResolvedValue(unlocked);
  await act(async () => { fireEvent.click(screen.getByText("Restore purchases")); });
  expect(screen.getByText("Owned")).toBeTruthy();
});
