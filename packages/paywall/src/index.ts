import {
  type NetworkDisplay,
  type PageConfig,
  type PaywallConfig,
  type PaywallData,
  type PaywallProvider,
} from "./types";
import { type PaymentRequired } from "@x402/core/types";
import { version } from "../package.json";

type PaywallOptions = {
  /**
   * Where the browser loads the page's script from. It defaults to this
   * version on jsDelivr. Set it only to serve the script yourself, such as
   * when your Content Security Policy allows scripts from your own origin
   * alone: serve `dist/browser/` and point this at its `paywall.js`.
   */
  scriptUrl?: string;
};

/** A family of networks the page pays on, for `withNetwork`. */
export type PaywallNetwork = {
  /** The CAIP-2 namespace, such as `eip155`. */
  family: string;
};

/** EVM chains, through RainbowKit. */
export const evmPaywall: PaywallNetwork = {
  family: "eip155",
};

/** Stellar, through Stellar Wallets Kit. */
export const stellarPaywall: PaywallNetwork = {
  family: "stellar",
};

/** Gno.land, through Adena. */
export const gnoPaywall: PaywallNetwork = {
  family: "gno",
};

const defaultScriptUrl = `https://cdn.jsdelivr.net/npm/@kite-01/paywall@${version}/dist/browser/paywall.js`;

const escapeHtml = (value: string) => {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
};

const scriptJson = (value: unknown) => {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll(" ", "\\u2028")
    .replaceAll(" ", "\\u2029");
};

type KiteExtra = {
  price?: unknown;
  currency?: unknown;
  network?: unknown;
};

const kiteOf = (extra: unknown): KiteExtra | undefined => {
  const kite = (extra as { kite?: unknown } | undefined)?.kite;
  return kite && typeof kite === "object" ? (kite as KiteExtra) : undefined;
};

const displayOf = (value: unknown): NetworkDisplay | undefined => {
  const display = value as Partial<NetworkDisplay> | undefined;
  if (!display || typeof display.name !== "string") return undefined;

  return {
    name: display.name,
    ...(typeof display.icon === "string" ? { icon: display.icon } : {}),
    ...(typeof display.symbol === "string" ? { symbol: display.symbol } : {}),
    ...(typeof display.decimals === "number"
      ? { decimals: display.decimals }
      : {}),
    ...(Array.isArray(display.rpcUrls)
      ? {
          rpcUrls: display.rpcUrls.filter(
            (url): url is string => typeof url === "string",
          ),
        }
      : {}),
  };
};

// the price and each network's display, from the config or else the offers' extra.kite
const pageConfig = (
  paymentRequired: PaymentRequired,
  config: PaywallConfig | undefined,
  families: string[],
): PageConfig => {
  const kites = paymentRequired.accepts.map((accepted) => ({
    network: accepted.network,
    kite: kiteOf(accepted.extra),
  }));

  const priced = kites.find(
    ({ kite }) =>
      (typeof kite?.price === "string" || typeof kite?.price === "number") &&
      typeof kite.currency === "string",
  )?.kite;

  const networks: Record<string, NetworkDisplay> = {};
  for (const { network, kite } of kites) {
    const display = displayOf(kite?.network);
    if (display) {
      networks[network] = display;
    }
  }

  Object.assign(networks, config?.networks);

  const price = config?.price ?? (priced?.price as string | number | undefined);
  const currency = config?.currency ?? (priced?.currency as string | undefined);

  return {
    ...(price !== undefined && currency ? { price, currency } : {}),
    ...(Object.keys(networks).length ? { networks } : {}),
    ...(config?.appName ? { appName: config.appName } : {}),
    ...(families.length ? { families } : {}),
  };
};

class PaywallBuilder {
  private families: string[] = [];
  private config: PaywallConfig = {};

  constructor(private readonly options: PaywallOptions = {}) {}

  /** Pay on this family of networks. With none, the page pays on every family it knows. */
  withNetwork = (network: PaywallNetwork) => {
    if (!this.families.includes(network.family)) {
      this.families.push(network.family);
    }

    return this;
  };

  /** Settings for every page, merged under the ones the middleware passes. */
  withConfig = (config: PaywallConfig) => {
    this.config = { ...this.config, ...config };
    return this;
  };

  /**
   * The page a browser gets with a 402: it lists the chains in `accepts`,
   * connects a wallet for the one picked, pays and loads what was paid for.
   */
  build = (): PaywallProvider => {
    const scriptUrl = this.options.scriptUrl ?? defaultScriptUrl;
    const families = [...this.families];
    const defaults = { ...this.config };

    return {
      generateHtml: (paymentRequired, config) => {
        const data: PaywallData = {
          paymentRequired,
          config: pageConfig(
            paymentRequired,
            { ...defaults, ...config },
            families,
          ),
        };

        const heading =
          paymentRequired.resource?.description ?? "Payment Required";
        const description =
          paymentRequired.resource?.description ??
          (data.config.price !== undefined && data.config.currency
            ? `Pay ${data.config.price} ${data.config.currency} to access this content.`
            : "Pay to access this content.");

        return `
          <!doctype html>
          <html lang="en">
            <head>
              <meta charset="utf-8" />
              <meta name="viewport" content="width=device-width, initial-scale=1" />
              <meta name="robots" content="noindex" />
              <meta name="description" content="${escapeHtml(description)}" />
              <meta property="og:title" content="${escapeHtml(heading)}" />
              <meta property="og:description" content="${escapeHtml(description)}" />
              <meta property="og:type" content="website" />
              <title>${escapeHtml(heading)}</title>
              <script type="application/json" id="kite-paywall">${scriptJson(data)}</script>
              <script type="module" src="${escapeHtml(scriptUrl)}"></script>
            </head>
          
            <body>
              <noscript>Your browser does not support JavaScript!</noscript>
            </body>
          </html>
      `;
      },
    };
  };
}

/**
 *
 * `createPaywall().withNetwork(evmPaywall).withConfig({ appName }).build()`.
 */
export const createPaywall = (options: PaywallOptions = {}) => {
  return new PaywallBuilder(options);
};

/** The paywall on every network family: `createPaywall(options).build()`. */
export const paywall = (options: PaywallOptions = {}): PaywallProvider => {
  return createPaywall(options).build();
};
