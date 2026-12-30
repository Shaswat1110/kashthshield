import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";

/** Starts downloading the map together with the page, instead of after it. */
const mapEarly = (): Plugin => ({
  name: "map-early",
  transformIndexHtml: {
    order: "post",
    handler: (_html, { bundle }) =>
      Object.values(bundle ?? {}).filter((f) => f.type === "chunk" && /^(MapStage|setup)$/.test(f.name)).map((f) => ({
        tag: "link", attrs: { rel: "modulepreload", crossorigin: true, href: `${base}${f.fileName}` }, injectTo: "head" as const,
      })),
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
