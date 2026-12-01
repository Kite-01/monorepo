import type { PaymentRequired } from "@x402/core/types";

/** How a network is shown, by its CAIP-2 id. */
export type NetworkDisplay = {
  name: string;
  icon?: string;
  /** The token `amount` is in, such as USDC. */
  symbol?: string;
  decimals?: number;
  testnet?: boolean;
};

export type PaywallConfig = {
  appName?: string;
  appLogo?: string;
  /** The protected URL. The page pays the URL it's on, so this is only shown. */
  currentUrl?: string;
  /** The price as the seller set it, shown above the chains. */
  price?: string | number;
  currency?: string;
  networks?: Record<string, NetworkDisplay>;
  /** Browser RPC per CAIP-2 network, needed for Stellar mainnet. */
  rpcUrls?: Record<string, string>;
  /** Shown with a testnet badge. */
  testnet?: boolean;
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
