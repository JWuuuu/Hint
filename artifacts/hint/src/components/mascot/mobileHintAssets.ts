import connected from "../../../mascot-library/versions/v3.2/assets/connected-geometry.json";
import emptyRest from "../../../mascot-library/versions/v3.2/assets/empty-rest.png";
import expression from "../../../mascot-library/versions/v3.2/assets/expression-geometry.json";
import geometry from "../../../mascot-library/versions/v3.2/assets/geometry.json";
import letterGeometry from "../../../mascot-library/versions/v3.2/assets/letter-geometry.json";
import type { HintAssets } from "../../../mascot-library/versions/v3.2/src/index";

// Daily supplies the chosen back at runtime. The two study cards only appear
// in the standalone preview. The three largest remaining PNGs have lossless copies.
const textures = import.meta.glob<string>([
  "../../../mascot-library/versions/v3.2/assets/mobile/*.{png,webp}",
  "!../../../mascot-library/versions/v3.2/assets/mobile/{daily-card-*,approved-rest,expression-body,letter-detail}.png",
], {
  eager: true, import: "default", query: "?url&no-inline",
});
const images: Record<string, string> = { "empty-rest": emptyRest };
for (const [path, url] of Object.entries(textures)) {
  images[path.slice(path.lastIndexOf("/") + 1, path.lastIndexOf("."))] = url;
}

// JSON imports widen coordinate pairs to arrays. The parity test checks the full geometry against the preview.
export const assets = {
  images, geometry, letterGeometry, expressionGeometry: { ...expression, connected },
} as unknown as HintAssets;
