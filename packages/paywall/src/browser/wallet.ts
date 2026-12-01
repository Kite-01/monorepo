import type { PaymentRequirements } from "@x402/core/types";
import type { PaywallConfig } from "../types";

/** A wallet the page can offer, such as one of several EVM extensions. */
export type WalletOption = {
  id: string;
  name: string;
  icon?: string;
};

/** A connected wallet that signs x402 payments on one network. */
export type Wallet = {
  name: string;
  address: string;
  /** The `payload` of an x402 PaymentPayload for these requirements. */
  pay: (requirements: PaymentRequirements) => Promise<Record<string, unknown>>;
};

export type ConnectContext = {
  config: PaywallConfig;
  /** Asks which wallet to use when there's more than one; null if dismissed. */
  choose: (options: WalletOption[]) => Promise<WalletOption | null>;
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
