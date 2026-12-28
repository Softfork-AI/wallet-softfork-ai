import { defineConfig } from "vite";

// One ES module for the trading-key frame; `pnpm build` writes it next to trading-key.js.
export default defineConfig({
  build: {
    lib: { entry: "src/trading-key-crypto.ts", formats: ["es"], fileName: () => "trading-key-crypto.js" },
    outDir: "site",
    emptyOutDir: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
