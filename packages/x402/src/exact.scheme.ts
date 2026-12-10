import {
  type AssetAmount,
  type PaymentRequirements,
  type Price,
  type SchemeNetworkServer,
  type SupportedKind,
} from "@x402/core/types";
import { type KiteOffers } from "./offers";

export class KiteExactScheme implements SchemeNetworkServer {
  readonly scheme = "exact";
  readonly defaultAssetTransferMethod: string;
  readonly paymentFlows: SchemeNetworkServer["paymentFlows"];

  constructor(
    private readonly offers: KiteOffers,
    family: "eip155" | "stellar" | "gno",
  ) {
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
    const offer = this.offers.get(paymentRequirements.payTo);
    if (!offer) {
      return paymentRequirements;
    }

    return {
      ...paymentRequirements,
      asset: offer.asset,
      amount: offer.amount,
      maxTimeoutSeconds: offer.maxTimeoutSeconds,
      extra: {
        ...paymentRequirements.extra,
        ...offer.extra,
      },
    };
  };
}
