import { defineConfig } from "tsdown";

export default defineConfig([
  {
    entry: ["src/index.ts"],
    format: ["esm", "cjs"],
    dts: true,
    platform: "neutral",
  },
  {
    // what the paywall page loads; each chain family is a chunk of its own
    entry: { paywall: "src/browser/index.ts" },
    outDir: "dist/browser",
    format: ["esm"],
    platform: "browser",
    dts: false,
    minify: true,
    deps: { alwaysBundle: () => true, onlyBundle: false },
    clean: false,
  },
]);
