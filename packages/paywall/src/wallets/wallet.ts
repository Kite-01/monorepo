import { type PaymentRequirements } from "@x402/core/types";

export type Wallet = {
  name: string;
  icon?: string;
  address: string;
  pay: (requirements: PaymentRequirements) => Promise<Record<string, unknown>>;
  balance: (requirements: PaymentRequirements) => Promise<bigint | null>;
};

export class WalletError extends Error {
  override name = "WalletError";
}
