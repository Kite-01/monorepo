import type { PaymentRequirements } from "@x402/core/types";
import type { PaywallConfig } from "../types";

/** A connected wallet that signs x402 payments on one network. */
export type Wallet = {
  name: string;
  address: string;
  /** The `payload` of an x402 PaymentPayload for these requirements. */
  pay: (requirements: PaymentRequirements) => Promise<Record<string, unknown>>;
  /** What the wallet holds of the requirements' asset, in base units; null if unknown. */
  balance: (requirements: PaymentRequirements) => Promise<bigint | null>;
};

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

/** Thrown with a message the payer can act on. */
export class WalletError extends Error {
  override name = "WalletError";
}
