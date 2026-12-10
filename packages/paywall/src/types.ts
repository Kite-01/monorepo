import type { PaymentRequired } from "@x402/core/types";
import type { PaywallConfig as X402PaywallConfig } from "@x402/core/server";

/** How a network is shown, by its CAIP-2 id. */
export type NetworkDisplay = {
  name: string;
  icon?: string;
  /** The token `amount` is in, such as USDC. */
  symbol?: string;
  decimals?: number;
  rpcUrls?: string[];
};

/**
 * x402's `PaywallConfig`, with what Kite adds. `appName` only names the app to
 * the wallet a payer connects: the page names the merchant by its own address,
 * so nothing here can make it pose as another site. `appLogo` isn't shown, for
 * the same reason.
 *
 * The price and each network's display come from the offers' `extra.kite`,
 * which `@kite-01/x402` fills in. Set them here only to override it.
 */
export type PaywallConfig = X402PaywallConfig & {
  /** The price as the seller set it, the page's headline. */
  price?: string | number;
  currency?: string;
  /** How each chain is shown, by CAIP-2 id. */
  networks?: Record<string, NetworkDisplay>;
};

/** The same shape as `@x402/core`'s paywall provider, so x402's middleware takes it. */
export type PaywallProvider = {
  generateHtml: (
    paymentRequired: PaymentRequired,
    config?: PaywallConfig,
  ) => string;
};

/** What the page reads from the HTML it's served in. */
export type PaywallData = {
  paymentRequired: PaymentRequired;
  config: PageConfig;
};

export type PageConfig = {
  price?: string | number;
  currency?: string;
  networks?: Record<string, NetworkDisplay>;
  /** The name the page gives the wallets it connects. */
  appName?: string;
  /** The CAIP-2 namespaces the page pays on, such as `eip155`. All when unset. */
  families?: string[];
};
