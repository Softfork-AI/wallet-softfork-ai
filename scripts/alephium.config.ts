import { defineConfig } from "vite";

// Keep the SDK in the independently served wallet site.
export default defineConfig({
  build: {
    lib: { entry: "src/alephium.ts", formats: ["es"], fileName: () => "alephium.js" },
    outDir: "site",
    emptyOutDir: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
