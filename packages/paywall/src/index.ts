export type {
  NetworkDisplay,
  PaywallConfig,
  PaywallData,
  PaywallProvider,
} from "./types";

import type { PaywallConfig, PaywallData, PaywallProvider } from "./types";
import type { PaymentRequired } from "@x402/core/types";
import { version } from "../package.json";

export type PaywallOptions = {
  /**
   * Where the browser loads the page's script from. It defaults to this
   * version on jsDelivr. Set it only to serve the script yourself, such as
   * when your Content Security Policy allows scripts from your own origin
   * alone: serve `dist/browser/` and point this at its `paywall.js`.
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

const scriptJson = (value: unknown) => {
  return (
    JSON.stringify(value)
      .replaceAll("<", "\\u003c")
      .replaceAll(">", "\\u003e")
      .replaceAll("&", "\\u0026")
      // the line and paragraph separators, written as escapes so no editor drops them
      .replaceAll("\u2028", "\\u2028")
      .replaceAll("\u2029", "\\u2029")
  );
};

/**
 * The page a browser gets with a 402: it lists the chains in `accepts`, connects
 * a wallet for the one picked, pays and loads what was paid for.
 */
export const paywall = (options: PaywallOptions = {}): PaywallProvider => {
  const scriptUrl = options.scriptUrl ?? defaultScriptUrl;

  return {
    generateHtml: (
      paymentRequired: PaymentRequired,
      config?: PaywallConfig,
    ) => {
      const data: PaywallData = {
        paymentRequired,
        config: {
          price: config?.price,
          currency: config?.currency,
          networks: config?.networks,
        },
      };

      const title = "Payment Required";

      return `
      <!doctype html>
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
            <noscript>This page takes x402 payment, which needs JavaScript.</noscript>
          </body>
        </html>
      `;
    },
  };
};
