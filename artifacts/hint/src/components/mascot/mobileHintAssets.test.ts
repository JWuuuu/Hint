import { expect, it, vi } from "vitest";
import { assets as preview } from "../../../mascot-library/versions/v3.2/preview/hint-assets.js";
import { assets } from "./mobileHintAssets";

it("ships a local PNG for every guide texture and preserves the animation geometry", () => {
  expect(Object.keys(assets.images).sort()).toEqual(Object.keys(preview.images).sort());
  for (const url of Object.values(assets.images)) expect(url).toMatch(/\.png(?:\?|$)/);
  expect(assets).toEqual({ ...preview, images: assets.images });
});

it("reports the texture name when the renderer stalls before it can draw", async () => {
  const { createRenderer } = await import("../../../mascot-library/versions/v3.2/src/renderer.js");
  vi.useFakeTimers();
  vi.stubGlobal("Image", class {});
  try {
    const render = createRenderer({}, { images: { "paw-1": "/paw.png" } });
    const failure = expect(render).rejects.toThrow("Timed out loading paw-1");
    await vi.advanceTimersByTimeAsync(8000);
    await failure;
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
