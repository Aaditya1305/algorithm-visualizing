/**
 * vite.lib.config.ts – Library build for the reusable engine surface.
 *
 * Produces a single ES module in dist-lib from src/lib/index.ts. The catalog
 * and the app shell are intentionally excluded so consumers can bring their
 * own algorithm modules.
 */

import { fileURLToPath, URL } from "node:url";

import { defineConfig } from "vite";

export default defineConfig({
    resolve: {
        alias: {
            "@": fileURLToPath(new URL("./src", import.meta.url)),
        },
    },
    build: {
        outDir: "dist-lib",
        emptyOutDir: true,
        lib: {
            entry: fileURLToPath(new URL("./src/lib/index.ts", import.meta.url)),
            name: "AlgoVizEngine",
            fileName: "algorithm-visualizing",
            formats: ["es"],
        },
        rollupOptions: {
            // Vue and Pinia belong to the consuming application.
            external: ["vue", "pinia"],
        },
    },
});
