import { providerSignal, withProviderDeadline } from "./providerCancellation";

type Provider = "openai" | "astrology" | "nasa";
const services = {
  openai: "The reading service is temporarily unavailable.",
  astrology: "Chart calculations are temporarily unavailable.",
  nasa: "The daily sky image is temporarily unavailable.",
};
const cooldownSeconds = 15;

export class ProviderUnavailable extends Error {
  constructor(readonly provider: Provider, readonly retryAfter: number, readonly status: 429 | 502 | 503) {
    super(`${services[provider]} Please retry in a moment.`);
    this.name = "ProviderUnavailable";
  }
}

// Never keep the provider URL, its response body or its credentials in memory
// as part of the circuit state. Only a bounded delay crosses the API boundary.
function retryDelay(value: string | null | undefined) {
  if (!value) return 0;
  const seconds = /^\d+$/.test(value) ? Number(value) : Math.ceil((Date.parse(value) - Date.now()) / 1000);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 300) : 0;
}

function closed() {
  return { failures: 0, lastFailure: 0, retryAt: 0, probing: false };
}

class ProviderCircuit {
  private state = closed();
  constructor(readonly provider: Provider) {}

  reset() {
    this.state = closed();
  }

  needsProbe() {
    return this.state.retryAt > 0 && this.state.retryAt <= Date.now();
  }

  check() {
    const remaining = this.state.retryAt - Date.now();
    if (remaining > 0 || this.state.probing) {
      throw new ProviderUnavailable(this.provider, Math.max(1, Math.ceil(remaining / 1000)), 503);
    }
  }

  async run<T>(work: () => Promise<T>): Promise<T> {
    this.check();
    const state = this.state;
    // After cooldown only one caller probes. A late result from an earlier
    // generation must not close the circuit or prolong an outage.
    state.probing = state.retryAt > 0;
    try {
      const result = await work();
      if (state === this.state) {
        state.failures = 0;
        state.retryAt = 0;
      }
      return result;
    } catch (error) {
      if (providerSignal()?.aborted || error instanceof ProviderUnavailable) throw error;
      const failure = error as { status?: number; headers?: Headers; retryAfter?: string };
      const status = failure?.status;
      const now = Date.now();
      const delay = retryDelay(failure?.retryAfter ?? failure?.headers?.get?.("retry-after"));
      let retryAfter = delay || 2;
      // An individual invalid request should never block other users.
      if (state === this.state && (!status || status >= 500 || [401, 403, 408, 429].includes(status))) {
        state.failures = now - state.lastFailure > 30_000 ? 1 : state.failures + 1;
        state.lastFailure = now;
        if (state.probing || state.failures >= 3 || delay || status === 429) {
          retryAfter = delay || cooldownSeconds;
          this.state = { ...closed(), retryAt: now + retryAfter * 1000 };
        }
      }
      throw new ProviderUnavailable(this.provider, retryAfter, status === 429 ? 429 : 502);
    } finally {
      state.probing = false;
    }
  }
}

export const openaiCircuit = new ProviderCircuit("openai");
export const astrologyCircuit = new ProviderCircuit("astrology");
export const nasaCircuit = new ProviderCircuit("nasa");

export function openaiRequest<T>(timeoutMs: number, work: (signal: AbortSignal) => Promise<T>) {
  return openaiCircuit.run(() => withProviderDeadline(timeoutMs, work));
}
