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
    inputOptions: {
      // RainbowKit marks its modules "use client" for React Server Components
      onLog: (level, log, handler) => {
        if (log.code !== "MODULE_LEVEL_DIRECTIVE") handler(level, log);
      },
    },
    deps: { alwaysBundle: () => true, onlyBundle: false },
    clean: false,
    copy: [
      {
        from: "node_modules/@rainbow-me/rainbowkit/dist/index.css",
        to: "dist/browser",
        rename: "rainbowkit.css",
      },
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
