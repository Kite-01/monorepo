import type { PaymentRequired } from "@x402/core/types";
import { version } from "../package.json";
import type { PaywallConfig, PaywallData, PaywallProvider } from "./types";

export type {
  NetworkDisplay,
  PaywallConfig,
  PaywallData,
  PaywallProvider,
} from "./types";

export type PaywallOptions = PaywallConfig & {
  /**
   * Where the browser loads the paywall's script from. Defaults to this
   * version on jsDelivr; point it at `dist/browser/paywall.js` to serve it yourself.
   */
  scriptUrl?: string;
};

export const defaultScriptUrl = `https://cdn.jsdelivr.net/npm/@kite-01/paywall@${version}/dist/browser/paywall.js`;

const escapeHtml = (value: string) => {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
};

// JSON inside <script> ends at the first "</script", whatever the quoting
const scriptJson = (value: unknown) => {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll(" ", "\\u2028")
    .replaceAll(" ", "\\u2029");
};

/**
 * The page a browser gets with a 402: it lists the chains in `accepts`, connects
 * a wallet for the one picked, pays and loads what was paid for.
 */
export const paywall = (options: PaywallOptions = {}): PaywallProvider => {
  const { scriptUrl = defaultScriptUrl, ...defaults } = options;

  return {
    generateHtml: (
      paymentRequired: PaymentRequired,
      config?: PaywallConfig,
    ) => {
      const merged: PaywallConfig = {
        ...defaults,
        ...config,
        networks: { ...defaults.networks, ...config?.networks },
        rpcUrls: { ...defaults.rpcUrls, ...config?.rpcUrls },
      };

      const data: PaywallData = { paymentRequired, config: merged };
      const title = merged.appName
        ? `Payment required · ${merged.appName}`
        : "Payment required";

      return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>${escapeHtml(title)}</title>
    <script type="application/json" id="kite-paywall">${scriptJson(data)}</script>
    <script type="module" src="${escapeHtml(scriptUrl)}"></script>
  </head>
  <body>
    <noscript>This page takes an x402 payment, which needs JavaScript.</noscript>
  </body>
</html>
`;
    },
  };
};
