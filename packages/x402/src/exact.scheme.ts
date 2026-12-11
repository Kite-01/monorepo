import {
  type AssetAmount,
  type PaymentRequirements,
  type Price,
  type SchemeNetworkServer,
  type SupportedKind,
} from "@x402/core/types";

export class KiteExactScheme implements SchemeNetworkServer {
  readonly scheme = "exact";
  readonly defaultAssetTransferMethod: string;
  readonly paymentFlows: SchemeNetworkServer["paymentFlows"];

  constructor(family: "eip155" | "stellar" | "gno") {
    this.defaultAssetTransferMethod =
      family === "eip155" ? "eip3009" : "default";

    this.paymentFlows = {
      [this.defaultAssetTransferMethod]: {
        supported: ["authorization"],
        default: "authorization",
      },
    };
  }

  parsePrice = async (price: Price): Promise<AssetAmount> => {
    if (typeof price === "object" && price && "asset" in price) {
      return price;
    }

    throw new Error(
      "A Kite offer is priced by Kite: use kiteAccepts() for the route's accepts",
    );
  };

  enhancePaymentRequirements = async (
    paymentRequirements: PaymentRequirements,
    _supportedKind: SupportedKind,
  ): Promise<PaymentRequirements> => {
    const kite = paymentRequirements.extra?.kite as
      { maxTimeoutSeconds?: unknown } | undefined;

    const maxTimeoutSeconds = kite?.maxTimeoutSeconds;
    if (typeof maxTimeoutSeconds !== "number") {
      return paymentRequirements;
    }

    return { ...paymentRequirements, maxTimeoutSeconds };
  };
}
