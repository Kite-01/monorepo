import type { PaymentRequirements } from "@x402/core/types";
import type { PaywallConfig } from "../types";
import type { Wallet } from "../wallets/wallet";

export { WalletError, type Wallet } from "../wallets/wallet";

export type ConnectContext = {
  config: PaywallConfig;
  /** The site asking to connect, by the address the browser shows: its host. */
  site: string;
  /** Where the page's script, fonts and stylesheets are, ending in a slash. */
  assets: string;
};

/** Every chain of one kind, such as every EVM chain. */
export type Family = {
  /** Connects for these requirements' network; null if the payer backed out. */
  connect: (
    requirements: PaymentRequirements,
    context: ConnectContext,
  ) => Promise<Wallet | null>;
};
