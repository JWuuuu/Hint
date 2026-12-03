/** Encode full-resolution pixels without blocking receipt controls in WebKit. */
export function createReceiptPng(canvas: HTMLCanvasElement, signal?: AbortSignal): Promise<Blob> {
  return new Promise((resolve, reject) => {
    let worker: Worker | undefined;
    let settled = false;
    const finish = (error?: unknown, blob?: Blob) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      if (worker) {
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        worker.terminate();
      }
      if (error) reject(error);
      else if (blob?.size && blob.type === "image/png") resolve(blob);
      else reject(new Error("Receipt export failed"));
    };
    const cancel = () => finish(new DOMException("Receipt cancelled", "AbortError"));
    const timer = setTimeout(() => finish(new Error("Receipt export timed out")), 5_000);
    if (signal?.aborted) { cancel(); return; }
    signal?.addEventListener("abort", cancel, { once: true });

    const bitmapEncoder = typeof OffscreenCanvas !== "undefined"
      && typeof OffscreenCanvas.prototype.convertToBlob === "function" && typeof createImageBitmap === "function";
    let nativeStarted = false;
    const nativeEncode = () => {
      if (settled || nativeStarted) return;
      nativeStarted = true;
      if (worker) {
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        worker.terminate(); worker = undefined;
      }
      try { canvas.toBlob(blob => finish(undefined, blob ?? undefined), "image/png"); }
      catch (error) { finish(error); }
    };
    const workerFailed = () => {
      // The raw-pixel route supplements browsers that previously used toBlob.
      // Keep that export if a module worker is blocked or fails to load.
      if (!bitmapEncoder) nativeEncode();
      else finish(new Error("Receipt export failed"));
    };
    if (typeof Worker === "undefined" || (!bitmapEncoder && typeof CompressionStream === "undefined")) {
      nativeEncode();
      return;
    }

    try {
      worker = new Worker(new URL("./receiptPng.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }: MessageEvent<{ blob?: Blob; error?: string }>) => {
        if (data.error) workerFailed();
        else finish(undefined, data.blob);
      };
      worker.onerror = event => { event.preventDefault(); workerFailed(); };
      worker.onmessageerror = workerFailed;
      if (!bitmapEncoder) {
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas unavailable");
        const { data: pixels } = context.getImageData(0, 0, canvas.width, canvas.height);
        worker.postMessage({ pixels, width: canvas.width, height: canvas.height }, [pixels.buffer]);
        return;
      }
      void createImageBitmap(canvas).then(bitmap => {
        if (settled) { bitmap.close(); return; }
        try { worker!.postMessage({ bitmap }, [bitmap]); }
        catch (error) { bitmap.close(); finish(error); }
      }, error => finish(error));
    } catch { workerFailed(); }
  });
}
