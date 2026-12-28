import { defineConfig } from "vite";

// One ES module for the wallet window; `pnpm build` writes it next to ledger.js.
export default defineConfig({
  build: {
    lib: { entry: "src/walletconnect.ts", formats: ["es"], fileName: () => "walletconnect.js" },
    outDir: "site",
    emptyOutDir: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
