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
    copy: [
      ...["dm-sans", "bricolage-grotesque"].flatMap((font) => [
        {
          from: `node_modules/@fontsource-variable/${font}/files/${font}-latin-wght-normal.woff2`,
          to: "dist/browser/fonts",
        },
        {
          from: `node_modules/@fontsource-variable/${font}/LICENSE`,
          to: `dist/browser/fonts/${font}`,
        },
      ]),
    ],
  },
]);
