import { useLayoutEffect } from "react";
import type { ReceiptSource } from "../receipt-printer/ReceiptShareDialog";

type AvailableReceipt = { source: ReceiptSource; replay?: () => boolean };
type Reader = () => AvailableReceipt | null;
const readers = new Set<Reader>();

// Ask the mounted screen for the same snapshot its Share button uses. Never
// search storage for a 'latest' reading, which might belong to another day.
export function useScreenshotReceipt(read: Reader) {
  useLayoutEffect(() => {
    readers.add(read);
    return () => { readers.delete(read); };
  }, [read]);
}

export function screenshotReceipt() {
  let available: AvailableReceipt | null = null;
  for (const read of readers) {
    const candidate = read();
    if (candidate?.replay) return candidate;
    if (candidate) available = candidate;
  }
  return available;
}
