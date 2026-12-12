import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "fs";
import path from "path";
import { copyMobileTarot } from "./scripts/mobileTarot";
import { mobileLanguages } from "./scripts/mobileLanguages";

const rawPort = process.env.PORT ?? "5173";

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH ?? "/";
const isTarotE2E = process.env.HINT_TAROT_E2E === "1";

const apiProxyTarget = process.env.API_PROXY_TARGET ?? "http://localhost:5050";

function copyTarotDeckAssets(): Plugin {
  let publicDir = "";
  let outDir = "";
  let mobile = false;
  let showClosedRooms = false;

  return {
    name: "copy-tarot-deck-assets",
    config(_, { command, mode }) {
      mobile = command === "build" && mode === "mobile";
      if (mobile) return { build: { copyPublicDir: false } };
    },
    configResolved(config) {
      showClosedRooms = config.env.VITE_HINT_SHOW_CLOSED_ROOMS === "1";
      publicDir = config.publicDir;
      outDir = config.build.outDir;
    },
    writeBundle() {
      if (!mobile) return;
      if (path.resolve(outDir) === path.resolve(publicDir)) throw new Error("Mobile output must be separate from public.");
      const tarot = path.resolve(publicDir, "brand/tarot");
      fs.cpSync(publicDir, outDir, { recursive: true, filter: file => file !== tarot });
      copyMobileTarot(tarot, path.resolve(import.meta.dirname, "mobile-tarot"), path.resolve(outDir, "brand/tarot"));
    },
    closeBundle() {
      // Static hosting can resolve direct /app child routes with the same built shell.
      const index = path.resolve(outDir, "index.html");
      if (fs.existsSync(index)) {
        fs.copyFileSync(index, path.resolve(outDir, "404.html"));
        // A receipt should still explain the beta when the app script is delayed.
        const landing = fs.readFileSync(index, "utf8").replace('<div id="root"></div>',
          '<div id="root"><main data-hint-download style="padding:12vh 8vw;text-align:center;color:#a98562"><h1>Hint for iPhone</h1><p>Daily Tarot and astrology</p></main></div>');
        fs.writeFileSync(path.resolve(outDir, "download.html"), landing);
        fs.copyFileSync(path.resolve(publicDir, ".well-known/apple-app-site-association"),
          path.resolve(outDir, "apple-app-site-association.json"));
      }
      // Only trim generated mobile output. The legacy sprite is unused, and
      // the icon sheet is needed only when the Personalities route is enabled.
      if (mobile && path.resolve(outDir) !== path.resolve(publicDir)) {
        const personalities = path.resolve(outDir, "personalities");
        fs.rmSync(path.join(personalities, "personality-sprite.png"), { force: true });
        if (!showClosedRooms) fs.rmSync(path.join(personalities, "personality-icons-simple.png"), { force: true });
        return;
      }
      const source = path.resolve(publicDir, "brand/tarot/decks");
      const destination = path.resolve(outDir, "brand/tarot/decks");
      if (!fs.existsSync(source)) return;
      fs.rmSync(destination, { recursive: true, force: true });
      fs.cpSync(source, destination, { recursive: true, force: true });
    },
  };
}

export default defineConfig({
  base: basePath,
  define: process.env.VITEST ? {} : { __HINT_CLASSIC_PREVIEW__: "false" },
  // Keep the test server's dependency rebuilds separate from the live phone preview.
  cacheDir: isTarotE2E ? path.resolve(import.meta.dirname, "node_modules/.vite-tarot-e2e") : undefined,
  plugins: [react(), tailwindcss(), mobileLanguages(), copyTarotDeckAssets()],
  optimizeDeps: {
    entries: ["index.html"],
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    // The Tailwind 4 interface requires the WebKit shipped with iOS 16.4.
    target: ["es2022", "safari16.4"],
    cssTarget: "safari16.4",
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    hmr: isTarotE2E ? false : undefined,
    watch: isTarotE2E ? null : {
      // Capacitor copies and test evidence are outputs, not live web source.
      ignored: ["**/ios/**", "**/android/**", "**/test-results/**", "**/e2e/__screenshots__/**", "**/mascot-library/**/evidence/**", "**/mascot-library/**/iterations/**", "**/mascot-library/**/releases/**"],
    },
    proxy: {
      "/api": {
        target: apiProxyTarget,
        changeOrigin: true,
      },
    },
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
