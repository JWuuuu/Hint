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

it("keeps six free backgrounds and hides sales outside a test build", async () => {
  fixture.available = false;
  await act(async () => { render(<Store />); });
  expect(screen.queryByText("Night Garden")).toBeNull();
  expect(fixture.status).not.toHaveBeenCalled();
  expect(BACKGROUND_STYLES).toHaveLength(6);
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
