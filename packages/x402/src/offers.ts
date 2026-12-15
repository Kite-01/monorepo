import {
  type KiteAcceptsOptions,
  type KiteExtra,
  type KiteNetworkDisplay,
} from "./types";
import { type PaymentRequirements, type Network } from "@x402/core/types";
import { type Kite } from "@kite-01/sdk";

export class KiteOffers {
  constructor(readonly kite: Kite) {}

  current = async (
    price: string,
    currency: string,
    networks?: string[] | KiteAcceptsOptions["networks"],
  ) => {
    const list = Array.isArray(networks) ? networks : undefined;
    const scope = networks && !Array.isArray(networks) ? networks : undefined;
    const include = list?.length
      ? list
      : scope?.include?.length
        ? scope.include
        : undefined;
    const exclude = scope?.exclude?.length ? scope.exclude : undefined;

    const { data } = await this.kite.x402.offers({
      body: {
        price,
        currency,
        ...(include ? { networks: include } : {}),
        ...(exclude ? { exclude } : {}),
      },
    });

    const offers = new Map<string, PaymentRequirements>();

    for (const accepted of data.accepts) {
      const display = data.networks[accepted.network] as
        KiteNetworkDisplay | undefined;

      const requirements: PaymentRequirements = {
        ...accepted,
        network: accepted.network as Network,
        extra: {
          ...accepted.extra,
          kite: {
            price,
            currency,
            maxTimeoutSeconds: accepted.maxTimeoutSeconds,
            network: display ?? {
              name: accepted.network,
            },
          } satisfies KiteExtra,
        },
      };

      offers.set(accepted.network, requirements);
    }

    return offers;
  };
}
