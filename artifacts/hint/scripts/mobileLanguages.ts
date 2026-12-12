import path from "node:path";
import type { Plugin } from "vite";
import { languageSources } from "../src/lib/i18n/languageSources";

const sources = Object.entries(languageSources);
const prefix = "hint-language-";

// The app reads some strings by key and others by their original English label.
// Share the reverse lookup between non-English packs. English can build it from
// its own messages, so it pays for neither a second dictionary nor an index file.
export function mobileLanguages(): Plugin {
  const source = path.resolve(import.meta.dirname, "../src/lib/i18n/languageSources.ts");
  const aliases = Object.entries(languageSources.en.messages).map(([key, text]) => [text, key]);
  return {
    name: "hint-mobile-languages",
    apply: (_, { command, mode }) => command === "build" && mode === "mobile",
    resolveId(id) {
      if (id.startsWith(prefix)) return "\0" + id;
    },
    load(id) {
      if (id === source) {
        const entries = sources.map(([code]) =>
          `${code}: () => import("${prefix}${code}").then(module => module.default)`);
        return `export const languageSources = {${entries.join(",")}};`;
      }
      if (id === "\0" + prefix + "aliases") return `export default new Map(${JSON.stringify(aliases)});`;
      const entry = sources.find(([code]) => id === "\0" + prefix + code);
      if (!entry) return;
      const [code, pack] = entry;
      if (code === "en") return `export default ${JSON.stringify(pack)};`;
      return `import aliases from "${prefix}aliases";
        export default { ...${JSON.stringify(pack)}, aliases };`;
    },
  };
}
