import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, apiUrl } from "./api";
import { getAnonId } from "./identity";

function nextDocumentFrame(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const cancel = () => {
      cancelAnimationFrame(frame);
      signal.removeEventListener("abort", cancel);
      reject(signal.reason);
    };
    const frame = requestAnimationFrame(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    });
    signal.addEventListener("abort", cancel, { once: true });
  });
}

export function useReadingDays() {
  const owner = getAnonId();
  const departing = useRef(false);
  useEffect(() => {
    const leaving = () => { departing.current = true; };
    window.addEventListener("beforeunload", leaving);
    return () => window.removeEventListener("beforeunload", leaving);
  }, []);
  return useQuery<string[]>({
    queryKey: ["reading-days", owner],
    queryFn: async ({ signal }) => {
      if (departing.current) {
        // WebKit pauses this document's frames during provisional navigation,
        // but its retry timer still runs. Wait until the old document can draw
        // again (including a 204/abandoned navigation), rather than losing the
        // retry or starting a fetch from a document being replaced.
        await nextDocumentFrame(signal);
        departing.current = false;
      }
      signal.throwIfAborted();
      const response = await apiFetch(apiUrl(`/api/reading-days?anonId=${encodeURIComponent(owner)}`), { signal });
      if (!response.ok) throw new Error("Reading dates unavailable");
      const dates: unknown = await response.json();
      if (!Array.isArray(dates) || !dates.every(date => typeof date === "string")) {
        throw new Error("Reading dates unavailable");
      }
      return dates;
    },
    staleTime: 30_000,
    retry: 1,
  });
}
