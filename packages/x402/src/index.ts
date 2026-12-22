import {
  type Network,
  type PaymentRequirements,
  type Price,
  type SupportedKind,
} from "@x402/core/types";
import {
  type KiteAcceptsCurrency,
  type KiteAcceptsOptions,
  type KiteAcceptsPrice,
  type KiteServerOptions,
} from "./types";
import { paidFor, priceOf, resolveNetworks, resolveValue } from "./utils";
import { x402ResourceServer as _x402ResourceServer } from "@x402/core/server";
import { paymentIdentifierResourceServerExtension } from "@x402/extensions/payment-identifier";
import { bazaarResourceServerExtension } from "@x402/extensions/bazaar";
import { KiteFacilitatorClient } from "./facilitator.client";
import { KiteExactScheme } from "./exact.scheme";
import { KiteOffers } from "./offers";
import { Kite } from "@kite-01/sdk";

export type Kite_x402ResourceServer = _x402ResourceServer & {
  kite: Kite;
  offers: KiteOffers;
};

const KiteAccept = Symbol("kiteAccept");

type KiteAcceptSpec = {
  price: KiteAcceptsPrice;
  currency: KiteAcceptsCurrency;
  networks?: KiteAcceptsOptions["networks"];
};

type KitePaymentOption = {
  scheme: "exact";
  network: Network;
  payTo: (context: { paymentHeader?: string }) => Promise<string>;
  price: (context: { paymentHeader?: string }) => Promise<{
    amount: string;
    asset: string;
    extra?: Record<string, unknown>;
  }>;
  [KiteAccept]: KiteAcceptSpec;
};

const PlaceholderNetwork = "eip155:*" as Network;

type BuildOption = {
  scheme: string;
  payTo: string | ((context: unknown) => string | Promise<string>);
  price: Price | ((context: unknown) => Price | Promise<Price>);
  network: Network;
  maxTimeoutSeconds?: number;
  extra?: Record<string, unknown>;
  [KiteAccept]?: KiteAcceptSpec;
};

const familyOf = (network: string) => {
  const family = network.split(":")[0];
  return family === "eip155" || family === "stellar" || family === "gno"
    ? family
    : undefined;
};

export const x402ResourceServer = async (
  options: KiteServerOptions,
): Promise<Kite_x402ResourceServer> => {
  const kite = new Kite({
    baseUrl: options.baseUrl.replace(/\/$/, ""),
    auth: options.auth,
  });

  const facilitator = new KiteFacilitatorClient(kite, options);
  const offers = new KiteOffers(kite);
  const server = new _x402ResourceServer(facilitator)
    .registerExtension(bazaarResourceServerExtension)
    .registerExtension(paymentIdentifierResourceServerExtension);

  for (const family of ["eip155", "stellar", "gno"] as const) {
    server.register(`${family}:*` as Network, new KiteExactScheme(family));
  }

  server.getSupportedKind = ((
    version: number,
    network: Network,
    scheme: string,
  ) => {
    if (version !== 2 || scheme !== "exact" || !familyOf(network)) {
      return undefined;
    }

    const supported: SupportedKind = {
      x402Version: 2,
      scheme: "exact",
      network,
      extra: {},
    };

    return supported;
  }) as typeof server.getSupportedKind;

  server.buildPaymentRequirementsFromOptions = (async (
    paymentOptions: BuildOption[],
    context: unknown,
  ) => {
    const paymentHeader = (context as { paymentHeader?: string } | undefined)
      ?.paymentHeader;
    const requirements: PaymentRequirements[] = [];
    const failures: unknown[] = [];

    for (const option of paymentOptions) {
      const accept = option[KiteAccept];

      if (!accept) {
        try {
          const payTo =
            typeof option.payTo === "function"
              ? await option.payTo(context)
              : option.payTo;
          const price =
            typeof option.price === "function"
              ? await option.price(context)
              : option.price;

          requirements.push(
            ...(await server.buildPaymentRequirements({
              scheme: option.scheme,
              payTo,
              price,
              network: option.network,
              maxTimeoutSeconds: option.maxTimeoutSeconds,
              extra: option.extra,
            })),
          );
        } catch (error) {
          failures.push(error);
        }

        continue;
      }

      let price: string;
      let currency: string;

      try {
        price = priceOf(
          await resolveValue<string | number>(accept.price, context),
        );

        currency = (
          await resolveValue<string>(accept.currency, context)
        ).toUpperCase();
      } catch (error) {
        failures.push(error);
        continue;
      }

      const accepted = paidFor(paymentHeader);
      const include = accept.networks?.include;
      const exclude = accept.networks?.exclude;
      const acceptedAllowed =
        accepted &&
        (!include?.length || include.includes(accepted.network)) &&
        !exclude?.includes(accepted.network);

      if (accepted && acceptedAllowed) {
        try {
          const extra = {
            ...accepted.extra,
            kite: {
              ...(accepted.extra?.kite as object | undefined),
              price,
              currency,
            },
          };

          requirements.push(
            ...(await server.buildPaymentRequirements({
              scheme: "exact",
              network: accepted.network as Network,
              payTo: accepted.payTo,
              price: {
                amount: accepted.amount,
                asset: accepted.asset,
                extra,
              },
              maxTimeoutSeconds: accepted.maxTimeoutSeconds,
              extra,
            })),
          );
          continue;
        } catch (error) {
          failures.push(error);
        }
      }

      const overlap = include?.find((network) => exclude?.includes(network));
      if (overlap) {
        failures.push(
          new Error(`${overlap} is in both include and exclude; pick one`),
        );
        continue;
      }

      let offersOn: Map<string, PaymentRequirements>;

      try {
        offersOn = await offers.current(price, currency, accept.networks);
      } catch (error) {
        failures.push(error);
        continue;
      }

      let networks: Network[];

      try {
        networks = resolveNetworks(
          [...offersOn.keys()],
          accept.networks,
        ) as Network[];
      } catch (error) {
        failures.push(error);
        continue;
      }

      if (!networks.length) {
        failures.push(
          new Error("x402 must be on for the chain and for the app"),
        );
        continue;
      }

      const built = await Promise.allSettled(
        networks.map(async (network) => {
          const offer = offersOn.get(network)!;

          return server.buildPaymentRequirements({
            scheme: "exact",
            network,
            payTo: offer.payTo,
            price: {
              amount: offer.amount,
              asset: offer.asset,
              extra: offer.extra,
            },
            maxTimeoutSeconds: offer.maxTimeoutSeconds,
            extra: offer.extra,
          });
        }),
      );

      built.forEach((result, index) => {
        if (result.status === "fulfilled") {
          requirements.push(...result.value);
          return;
        }

        console.warn(
          `Kite: leaving out ${networks[index] ?? "a network"}; no x402 offer right now`,
          result.reason,
        );
      });
    }

    if (!requirements.length) {
      if (failures.length) {
        throw failures[0];
      }

      throw new Error("Kite has no x402 offer on any requested network");
    }

    return requirements;
  }) as typeof server.buildPaymentRequirementsFromOptions;

  return Object.assign(server, {
    kite,
    offers,
  }) as Kite_x402ResourceServer;
};

export const accepts = (
  _server: Kite_x402ResourceServer,
  options: KiteAcceptsOptions,
): KitePaymentOption[] => {
  const price =
    typeof options.price === "function"
      ? options.price
      : priceOf(options.price);
  const currency =
    typeof options.currency === "function"
      ? options.currency
      : options.currency.toUpperCase();

  return [
    {
      scheme: "exact",
      network: PlaceholderNetwork,
      [KiteAccept]: {
        price,
        currency,
        networks: options.networks,
      },
      payTo: async () => {
        throw new Error("kiteAccepts is resolved by @kite-01/x402");
      },
      price: async () => {
        throw new Error("kiteAccepts is resolved by @kite-01/x402");
      },
    },
  ];
};
