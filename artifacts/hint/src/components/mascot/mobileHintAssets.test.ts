import { expect, it, vi } from "vitest";
import { assets as preview } from "../../../mascot-library/versions/v3.2/preview/hint-assets.js";
import { assets } from "./mobileHintAssets";

it("keeps the guide geometry and textures without the preview-only cards", () => {
  const required = Object.keys(preview.images).filter(name => !name.startsWith("daily-card-"));
  expect(Object.keys(assets.images).sort()).toEqual(required.sort());
  for (const [name, url] of Object.entries(assets.images)) {
    const ext = ["letter-detail", "expression-body", "approved-rest"].includes(name) ? ".webp" : ".png";
    expect(url.split("?")[0]).toMatch(name + ext);
  }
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
