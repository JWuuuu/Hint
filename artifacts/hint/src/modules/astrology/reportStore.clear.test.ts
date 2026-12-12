// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { clearLetters } from "./reportStore";

afterEach(() => vi.unstubAllGlobals());

it.each([false, true])("clears only earlier letters and waits for the storage transaction (abort: %s)", async abort => {
  const older = vi.fn();
  const current = vi.fn();
  const rows = [
    { value: { clearVersion: "before" }, delete: older },
    { value: { clearVersion: "after" }, delete: current },
  ];
  const changed = vi.fn();
  const close = vi.fn();
  const request = {
    result: null as unknown,
    onsuccess: () => {},
  };
  function advance() {
    const row = rows.shift();
    request.result = row && { ...row, continue: advance };
    request.onsuccess();
    if (!row) {
      if (abort) transaction.onabort();
      else transaction.oncomplete();
    }
  }
  const openCursor = vi.fn(() => { queueMicrotask(advance); return request; });
  const transaction = {
    objectStore: () => ({ index: () => ({ openCursor }) }),
    onabort: () => {}, oncomplete: () => {}, error: Error("busy"),
  };
  const opening = { result: { close, transaction: () => transaction }, onsuccess: () => {} };
  vi.stubGlobal("indexedDB", { open: () => { queueMicrotask(() => opening.onsuccess()); return opening; } });
  vi.stubGlobal("IDBKeyRange", { only: (owner: string) => owner });
  window.addEventListener("hint.celestialLetters.changed", changed);
  try {
    const clearing = clearLetters("reader", "after");
    if (abort) await expect(clearing).rejects.toThrow("busy");
    else await clearing;
    expect(openCursor).toHaveBeenCalledWith("reader");
    expect(older).toHaveBeenCalledOnce();
    expect(current).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalledTimes(abort ? 0 : 1);
    expect(close).toHaveBeenCalledOnce();
  } finally {
    window.removeEventListener("hint.celestialLetters.changed", changed);
  }
});
