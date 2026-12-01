import { defineConfig } from "tsdown";

export default defineConfig([
  {
    entry: ["src/index.ts"],
    format: ["esm", "cjs"],
    dts: true,
    platform: "neutral",
  },
  {
    // what Kite's checkout and other pages pay with, without the paywall's UI
    entry: { wallets: "src/wallets/index.ts" },
    format: ["esm"],
    dts: true,
    platform: "browser",
    clean: false,
  },
  {
    entry: {
      paywall: "src/browser/index.ts",
    },
    outDir: "dist/browser",
    format: ["esm"],
    platform: "browser",
    dts: false,
    minify: true,
    inputOptions: {
      onLog: (level, log, handler) => {
        if (log.code !== "MODULE_LEVEL_DIRECTIVE") {
          handler(level, log);
        }
      },
    },
    deps: {
      alwaysBundle: () => true,
      onlyBundle: false,
    },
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
