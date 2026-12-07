import type { PaymentRequired } from "@x402/core/types";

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
 * What the server tells the page about a request: `@kite-01/x402` fills it in
 * from the route and Kite. The page names the merchant by its own address, so
 * nothing here can make it pose as another site.
 */
export type PaywallConfig = {
  /** The price as the seller set it, the page's headline. */
  price?: string | number;
  currency?: string;
  /** How each chain is shown, by CAIP-2 id. */
  networks?: Record<string, NetworkDisplay>;
};

/** The same shape as `@x402/core`'s paywall provider, so either kind of server takes it. */
export type PaywallProvider = {
  generateHtml: (
    paymentRequired: PaymentRequired,
    config?: PaywallConfig,
  ) => string;
};

/** What the page reads from the HTML it's served in. */
export type PaywallData = {
  paymentRequired: PaymentRequired;
  config: PaywallConfig;
};
