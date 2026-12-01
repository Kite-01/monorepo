import type { PaymentRequirements } from "@x402/core/types";

/** A connected wallet that signs x402 payments on one network. */
export type Wallet = {
  name: string;
  icon?: string;
  address: string;
  /** The `payload` of an x402 PaymentPayload for these requirements. */
  pay: (requirements: PaymentRequirements) => Promise<Record<string, unknown>>;
  /** What the wallet holds of the requirements' asset, in base units; null if unknown. */
  balance: (requirements: PaymentRequirements) => Promise<bigint | null>;
};

/** Thrown with a message the payer can act on. */
export class WalletError extends Error {
  override name = "WalletError";
}
