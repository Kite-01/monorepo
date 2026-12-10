import type { PaymentRequirements } from "@x402/core/types";
import type { PageConfig } from "../types";
import type { Wallet } from "../wallets/wallet";

export { WalletError, type Wallet } from "../wallets/wallet";

export type ConnectContext = {
  config: PageConfig;
  site: string;
  assets: string;
};

export type Family = {
  connect: (
    requirements: PaymentRequirements,
    context: ConnectContext,
  ) => Promise<Wallet | null>;
};
