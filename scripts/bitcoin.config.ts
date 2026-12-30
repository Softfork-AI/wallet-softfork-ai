import { defineConfig } from "vite";

// Keep the SDK in the independently served wallet site.
export default defineConfig({
  build: {
    lib: { entry: "src/bitcoin.ts", formats: ["es"], fileName: () => "bitcoin.js" },
    outDir: "site",
    emptyOutDir: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
