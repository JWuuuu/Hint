import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, apiUrl } from "./api";
import { getAnonId } from "./identity";

export function useReadingDays() {
  const owner = getAnonId();
  const client = useQueryClient();
  const query = useQuery<string[]>({
    queryKey: ["reading-days", owner],
    queryFn: async ({ signal }) => {
      const response = await apiFetch(apiUrl(`/api/reading-days?anonId=${encodeURIComponent(owner)}`), { signal });
      if (!response.ok) throw new Error("Reading dates unavailable");
      return response.json();
    },
    staleTime: 30_000,
    retry: 1,
  });
  useEffect(() => {
    const queryKey = ["reading-days", owner];
    let departureTimer: ReturnType<typeof setTimeout> | undefined;
    let departed = false;
    let cancellation = Promise.resolve();
    const cancel = () => { departed = true; cancellation = client.cancelQueries({ queryKey, exact: true }); };
    const leaving = (event: BeforeUnloadEvent) => {
      // A replacement document can be pending before pagehide. Stop its old
      // calendar retry, but keep it if another handler prevents departure.
      // WebKit may drain microtasks between native event listeners. Check in
      // the next task so every beforeunload handler has had a chance to object.
      clearTimeout(departureTimer);
      departureTimer = setTimeout(() => { if (!event.defaultPrevented) cancel(); }, 0);
    };
    const restored = () => {
      if (!departed) return;
      departed = false;
      clearTimeout(departureTimer);
      void cancellation.then(() => client.refetchQueries({ queryKey, exact: true, type: "active" }));
    };
    window.addEventListener("beforeunload", leaving);
    window.addEventListener("pagehide", cancel);
    window.addEventListener("pageshow", restored);
    window.addEventListener("focus", restored);
    return () => {
      clearTimeout(departureTimer);
      window.removeEventListener("beforeunload", leaving);
      window.removeEventListener("pagehide", cancel);
      window.removeEventListener("pageshow", restored);
      window.removeEventListener("focus", restored);
    };
  }, [client, owner]);
  return query;
}
