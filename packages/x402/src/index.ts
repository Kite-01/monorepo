import { type KiteAcceptsOptions, type KiteServerOptions } from "./types";
import { paymentIdentifierResourceServerExtension } from "@x402/extensions/payment-identifier";
import { bazaarResourceServerExtension } from "@x402/extensions/bazaar";
import { priceOf, familyOf, paidFor } from "./utils";
import { KiteFacilitatorClient } from "./facilitator.client";
import { x402ResourceServer } from "@x402/core/server";
import { Kite, KiteError } from "@kite-01/sdk";
import { KiteExactScheme } from "./exact.scheme";
import { type Network } from "@x402/core/types";
import { KiteOffers } from "./offers";

export type KiteResourceServer = x402ResourceServer & {
  kite: Kite;
  offers: KiteOffers;
  networks: Network[];
};

export const kiteResourceServer = async (
  options: KiteServerOptions,
): Promise<KiteResourceServer> => {
  const kite = new Kite({
    baseUrl: options.baseUrl.replace(/\/$/, ""),
    auth: options.auth,
  });

  const facilitator = new KiteFacilitatorClient(kite, options);
  const offers = new KiteOffers(kite);
  const server = new x402ResourceServer(facilitator)
    .registerExtension(bazaarResourceServerExtension)
    .registerExtension(paymentIdentifierResourceServerExtension);

  const supported = await facilitator.getSupported();
  const networks = [
    ...new Set(
      supported.kinds
        .filter((kind) => kind.x402Version === 2 && kind.scheme === "exact")
        .map((kind) => kind.network),
    ),
  ];

  for (const family of ["eip155", "stellar", "gno"] as const) {
    if (networks.some((network) => familyOf(network) === family)) {
      server.register(
        `${family}:*` as Network,
        new KiteExactScheme(offers, family),
      );
    }
  }

  return Object.assign(server, {
    kite,
    offers,
    networks,
  });
};

export const kiteAccepts = (
  server: KiteResourceServer,
  options: KiteAcceptsOptions,
) => {
  const price = priceOf(options.price);
  const currency = options.currency.toUpperCase();
  const unknown = options.networks?.find(
    (network) => !server.networks.includes(network as Network),
  );

  if (unknown)
    throw new Error(`Kite takes no x402 payments on ${unknown} for this app`);

  const networks = options.networks?.length
    ? (options.networks as Network[])
    : server.networks;

  if (!networks.length)
    throw new Error("x402 must be on for the chain and for the app");

  const offerOn = async (
    network: Network,
    paymentHeader: string | undefined,
  ) => {
    const accepted = paidFor(paymentHeader);
    if (accepted?.network === network) {
      const paid = server.offers.paid(accepted.payTo, price, currency);
      if (paid) return paid;
    }

    const offers = await server.offers.current(
      price,
      currency,
      options.networks,
    );

    const offer = offers.get(network);
    if (!offer)
      throw new Error(`Kite has no x402 offer on ${network} at the moment`);

    return offer;
  };

  return networks.map((network) => ({
    scheme: "exact",
    network,
    payTo: async ({ paymentHeader }: { paymentHeader?: string }) => {
      const offer = await offerOn(network, paymentHeader);
      return offer.payTo;
    },
    price: async ({ paymentHeader }: { paymentHeader?: string }) => {
      const offer = await offerOn(network, paymentHeader);
      return {
        amount: offer.amount,
        asset: offer.asset,
      };
    },
  }));
};

export { KiteError };
