import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";

/** Tells the page early which files the map needs, so they don't load one after the other. */
const mapEarly = (): Plugin => ({
  name: "map-early",
  transformIndexHtml: {
    order: "post",
    handler: (_html, { bundle }) => {
      const files = Object.values(bundle ?? {});
      const code = files.filter((f) => f.type === "chunk" && /^(MapStage|setup)$/.test(f.name)).map((f) => f.fileName);
      const worker = files.map((f) => f.fileName).filter((name) => /maplibre-gl-worker.*\.js$/.test(name));
      const rest = [...worker, ...["streets.webp", "forest.png", "loss.png", "cleared.png"].map((name) => `overlays/${name}`)].map((name) => base + name);
      return [
        ...code.map((name) => ({ tag: "link", attrs: { rel: "modulepreload", crossorigin: true, href: base + name }, injectTo: "head" as const })),
        // App.tsx fetches these as soon as the page itself is there.
        { tag: "meta", attrs: { name: "map-files", content: rest.join(" ") }, injectTo: "head" as const },
      ];
    },
  },
  configResolved: (config) => { base = config.base; },
});
let base = "/";

export default defineConfig({
  plugins: [react(), mapEarly()],
  worker: { format: "es" },
  build: { chunkSizeWarningLimit: 2000 },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
