import { preloadable } from "../../lib/preload";

export const renderer = preloadable(() => import("../../../mascot-library/versions/v3.2/src/index"));
export const textures = preloadable(() => import.meta.env.MODE === "mobile"
  ? import("./mobileHintAssets")
  : import("../../../mascot-library/versions/v3.2/preview/hint-assets.js"));
