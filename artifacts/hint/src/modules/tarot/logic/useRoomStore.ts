import { recordBetaEvent } from "../../../lib/betaReport";
import { useEffect, useRef, useState } from "react";
import { getMobilePlatform } from "../../../lib/mobile/runtime";

export type StoreResult = {
  available: boolean;
  owned: boolean;
  price: string;
  state: "ready" | "cancelled" | "pending";
};
type Action = "status" | "purchase" | "restore";
type Bridge = Record<Action, () => Promise<StoreResult>> & {
  addListener: (event: "entitlementsChanged", callback: () => void) => Promise<{ remove: () => Promise<void> }>;
};

export function useRoomStore() {
  const [product, setProduct] = useState<StoreResult | null>(null);
  const [notice, setNotice] = useState<"pending" | "cancelled" | "empty" | "failed" | null>(null);
  const [busy, setBusy] = useState(false);
  const bridge = useRef<Bridge | null>(null);
  const requesting = useRef(false);
  const version = useRef(0);
  const refreshNeeded = useRef(false);
  const owned = useRef(false);
  const awaitingApproval = useRef(false);

  async function run(action: Action) {
    const plugin = bridge.current;
    if (!plugin || (action === "purchase" && (owned.current || awaitingApproval.current))) return;
    if (requesting.current) {
      if (action === "status") refreshNeeded.current = true;
      return;
    }
    const attempt = ++version.current;
    if (action === "purchase") recordBetaEvent("buy_tap");
    if (action !== "status") { requesting.current = true; setBusy(true); setNotice(null); }
    try {
      const reply = await plugin[action]();
      if (attempt !== version.current) return;
      if (reply?.available === false) { setProduct(null); return; }
      const purchaseOutcome = action === "purchase" && !reply?.owned &&
        (reply?.state === "pending" || reply?.state === "cancelled");
      if (reply?.available !== true || typeof reply.owned !== "boolean" ||
          (!reply.owned && (typeof reply.price !== "string" || !reply.price.trim())) ||
          (reply.state !== "ready" && !purchaseOutcome)) {
        throw new Error("Unconfirmed store result");
      }
      if (owned.current && !reply.owned) recordBetaEvent("access_removed");
      if (action === "restore") recordBetaEvent(reply.owned ? "restored" : "restore_empty");
      if (action === "purchase") {
        awaitingApproval.current = !reply.owned && reply.state === "pending";
        if (!reply.owned) recordBetaEvent(reply.state === "ready" ? "store_error" : reply.state);
      }
      if (reply.owned && !owned.current && (action === "purchase" || (action === "status" && awaitingApproval.current))) {
        recordBetaEvent("test_purchase");
      }
      // Restore only lists completed orders. An empty result says nothing
      // about an outstanding approval, so keep the purchase button disabled.
      if (reply.owned) awaitingApproval.current = false;
      owned.current = reply.owned;
      setProduct(reply);
      if (reply.owned) setNotice(null);
      else if (awaitingApproval.current) setNotice("pending");
      else if (action === "restore") setNotice("empty");
      else if (action === "purchase") setNotice(reply.state === "ready" ? "failed" : reply.state);
    } catch {
      if (attempt === version.current) {
        recordBetaEvent("store_error");
        // A temporary lookup failure is not a revocation. Keep an already
        // verified selection until StoreKit returns a definitive status.
        if (action === "status" && !owned.current && !awaitingApproval.current) setProduct(null);
        setNotice(awaitingApproval.current ? "pending" : "failed");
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

  return { product, busy, notice, purchase: () => run("purchase"), restore: () => run("restore") };
}
