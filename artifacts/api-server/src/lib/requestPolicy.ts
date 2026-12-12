import { setTimeout as wait } from "node:timers/promises";

// Leave time for the phone to receive the result before its own timer fires.
export const requestTimeout = {
  readiness: 3_000,
  ledger: 2_500,
  tarotChat: 11_500,
  tarotReading: 12_500,
  astrology: 15_000,
  provider: 20_000,
} as const;

const transientCodes = new Set(["ECONNRESET", "ECONNREFUSED", "EAI_AGAIN", "ETIMEDOUT", "UND_ERR_SOCKET", "08006", "57P03"]);

// Only a read can be repeated here. A lost POST response may already have
// created a letter, spent a provider budget or consumed a tester code.
export async function retryRead<T>(signal: AbortSignal, read: () => Promise<T>): Promise<T> {
  signal.throwIfAborted();
  try {
    return await read();
  } catch (error) {
    signal.throwIfAborted();
    const failure = error as { code?: string; cause?: { code?: string }; status?: number; retryAfter?: string | null };
    const code = failure?.code ?? failure?.cause?.code;
    // Respect upstream backoff. Don't replay a rate-limited read inside this request.
    const transient = failure?.status === undefined ? transientCodes.has(code ?? "") : [502, 503, 504].includes(failure.status);
    if (!transient || failure?.retryAfter != null) throw error;
    await wait(150, undefined, { signal });
    signal.throwIfAborted();
    return read();
  }
}
