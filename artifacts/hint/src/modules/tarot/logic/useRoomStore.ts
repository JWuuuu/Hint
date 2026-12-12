import { readBetaReport, recordBetaEvent } from "../../../lib/betaReport";
import { useEffect, useRef, useState } from "react";
import { getMobilePlatform } from "../../../lib/mobile/runtime";

export type StoreResult = {
  available: boolean;
  owned: boolean;
  price: string;
  catalogUnavailable?: boolean;
  alreadyOwned?: boolean;
  approvalPending?: boolean;
  state: "ready" | "cancelled" | "pending";
};
type Action = "status" | "purchase" | "restore";
type Bridge = Record<Action, () => Promise<StoreResult>> & {
  addListener: (event: "entitlementsChanged", callback: () => void) => Promise<{ remove: () => Promise<void> }>;
};

// Keep the original opt-in only in memory while the room is closed.
// StoreKit remains the only source of ownership.
let pendingOrder: { sample?: string } | undefined;

function validResult(reply: StoreResult, action: Action) {
  if (reply?.available !== true || typeof reply.owned !== "boolean" || typeof reply.price !== "string") return false;
  for (const flag of [reply.alreadyOwned, reply.catalogUnavailable, reply.approvalPending]) {
    if (flag !== undefined && typeof flag !== "boolean") return false;
  }
  if (reply.owned) return reply.state === "ready" && !reply.approvalPending && !reply.catalogUnavailable;
  if (reply.alreadyOwned) return false;
  if (reply.catalogUnavailable) return reply.state === "ready" && reply.price === "";
  if (!reply.price.trim()) return false;
  if (reply.state === "ready") return true;
  if (action !== "purchase") return false;
  if (reply.state === "pending") return reply.approvalPending !== false;
  return reply.state === "cancelled" && !reply.approvalPending;
}

export function useRoomStore() {
  const [product, setProduct] = useState<StoreResult | null>(null);
  const [notice, setNotice] = useState<"pending" | "cancelled" | "empty" | "failed" | null>(null);
  const [busy, setBusy] = useState(false);
  const bridge = useRef<Bridge | null>(null);
  const requesting = useRef(false);
  const version = useRef(0);
  const refreshNeeded = useRef(false);
  const owned = useRef(false);

  async function run(action: Action) {
    const plugin = bridge.current;
    if (!plugin || (action === "purchase" && (!product || product.catalogUnavailable || owned.current || pendingOrder))) return;
    if (requesting.current) {
      if (action === "status") refreshNeeded.current = true;
      return;
    }
    const attempt = ++version.current;
    // StoreKit ownership follows the device. Analytics follow the original opt-in.
    const sample = readBetaReport()?.sample;
    function record(event: Parameters<typeof recordBetaEvent>[0]) {
      if (sample && sample === readBetaReport()?.sample) recordBetaEvent(event);
    }
    if (action === "purchase") record("buy_tap");
    if (action !== "status") { requesting.current = true; setBusy(true); setNotice(null); }
    try {
      const reply = await plugin[action]();
      if (attempt !== version.current) return;
      if (reply?.available === false) {
        owned.current = false;
        setProduct(null);
        setNotice(null);
        return;
      }
      if (!validResult(reply, action)) throw new Error("Unconfirmed store result");
      if (reply.catalogUnavailable && action !== "purchase") record("store_error");
      if (owned.current && !reply.owned) record("access_removed");
      if (action === "restore") record(reply.owned ? "restored" : "restore_empty");
      if (action === "purchase" && !reply.owned) record(reply.state === "ready" ? "store_error" : reply.state);
      const purchased = action === "purchase" && !reply.alreadyOwned;
      const approved = action === "status" && pendingOrder && pendingOrder.sample === sample;
      if (reply.owned && !owned.current && (purchased || approved)) record("test_purchase");

      // Empty restores only describe completed transactions. A pending order
      // survives navigation until native status explicitly clears it.
      if (reply.owned || reply.approvalPending === false) pendingOrder = undefined;
      else if (reply.state === "pending") pendingOrder = { sample };
      else if (reply.approvalPending) pendingOrder ??= {};
      owned.current = reply.owned;
      setProduct(reply);
      if (reply.owned) setNotice(null);
      else if (pendingOrder) setNotice("pending");
      else if (action === "restore") setNotice("empty");
      else if (action === "status") setNotice(null);
      else if (action === "purchase") setNotice(reply.state === "ready" ? "failed" : reply.state);
    } catch {
      if (attempt === version.current) {
        record("store_error");
        // A temporary lookup failure is not a revocation. Keep an already
        // verified selection until StoreKit returns a definitive status.
        if (action === "status" && !owned.current) {
          setProduct(previous => previous ? { ...previous, catalogUnavailable: true, price: "" } : null);
        }
        setNotice(pendingOrder ? "pending" : "failed");
      }
    } finally {
      if (attempt === version.current && action !== "status") {
        requesting.current = false; setBusy(false);
        if (refreshNeeded.current) { refreshNeeded.current = false; void run("status"); }
      }
    }
  }

  useEffect(() => {
    if (getMobilePlatform() !== "ios") return;
    let stopped = false;
    let listener: { remove: () => Promise<void> } | undefined;
    const update = () => { if (!stopped && !document.hidden) void run("status"); };
    void import("@capacitor/core").then(async ({ Capacitor, registerPlugin }) => {
      if (stopped || !Capacitor.isPluginAvailable("HintRoomStore")) return;
      const plugin = registerPlugin<Bridge>("HintRoomStore");
      bridge.current = plugin;
      document.addEventListener("visibilitychange", update);
      update();
      listener = await plugin.addListener("entitlementsChanged", update);
      if (stopped) await listener.remove();
    }).catch(() => {});
    return () => {
      stopped = true; version.current++; bridge.current = null;
      document.removeEventListener("visibilitychange", update);
      void listener?.remove().catch(() => {});
    };
  }, []);

  return { product, busy, notice, refresh: () => run("status"), purchase: () => run("purchase"), restore: () => run("restore") };
}
