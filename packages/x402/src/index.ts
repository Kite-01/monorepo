import {
  FacilitatorResponseError,
  x402ResourceServer,
  type FacilitatorClient,
} from "@x402/core/server";
import type {
  AssetAmount,
  Network,
  PaymentPayload,
  PaymentRequirements,
  Price,
  SchemeNetworkServer,
  SettleResponse,
  SupportedKind,
  SupportedResponse,
  VerifyResponse,
} from "@x402/core/types";
import { Kite, KiteError, type KiteAuth } from "@kite-01/sdk";
import { decodePaymentSignatureHeader } from "@x402/core/http";
import { bazaarResourceServerExtension } from "@x402/extensions/bazaar";
import { paymentIdentifierResourceServerExtension } from "@x402/extensions/payment-identifier";

/** How a paywall shows a network, from what Kite knows about it. */
export type KiteNetworkDisplay = {
  name: string;
  icon?: string;
  /** The token amounts are in, such as USDC. */
  symbol?: string;
  decimals?: number;
  rpcUrls?: string[];
};

/**
 * What Kite adds to each payment requirement's `extra`, under `kite`: the price
 * as the seller set it, and how to show the network. Clients send it back
 * unchanged, and Kite doesn't read it.
 */
export type KiteExtra = {
  price: string;
  currency: string;
  network: KiteNetworkDisplay;
};

export type KiteServerOptions = {
  /** Your Kite server, such as https://pay.example.com */
  baseUrl: string;
  /** An API key with the `x402` scope. */
  auth: KiteAuth;
  /**
   * How many times `settle` asks again while Kite answers `settlement_pending`,
   * one second apart. Defaults to 3. After that the payment answers
   * `settlement_pending`, and the client can retry with the same payment: Kite
   * finishes the settlement either way.
   */
  pendingRetries?: number;
};

export type KiteAcceptsOptions = {
  /** Per request, in `currency`, such as "0.05". */
  price: number | string;
  /** Any currency Kite prices payment links in, such as USD or GBP. */
  currency: string;
  /** Limit the offers to these CAIP-2 networks. Defaults to every network Kite offers. */
  networks?: string[];
};

type Offer = {
  requirements: PaymentRequirements;
  // the offer's price, so a payment for another price isn't taken for it
  key: string;
  seenAt: number;
};

const OffersMs = 30_000; // how long one answer from /x402/offers is used
const OfferMs = 5 * 60_000; // how long an offer handed out can still be paid
const PendingMs = 1_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const failure = (error: unknown) => {
  if (error instanceof FacilitatorResponseError) return error;

  const message = error instanceof Error ? error.message : String(error);
  return new FacilitatorResponseError(`Kite: ${message}`);
};

const priceOf = (price: number | string) => {
  const value = String(price);
  if (!/^\d+(\.\d+)?$/.test(value) || Number(value) <= 0) {
    throw new Error(`price must be a positive amount, got ${value}`);
  }

  return value.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
};

/**
 * x402's `FacilitatorClient`, through Kite's signed API. A settlement Kite is
 * still confirming is asked again a few times before it answers
 * `settlement_pending`.
 */
export class KiteFacilitatorClient implements FacilitatorClient {
  private supported?: Promise<SupportedResponse>;

  constructor(
    readonly kite: Kite,
    private readonly options: { pendingRetries?: number } = {},
  ) {}

  verify = async (
    paymentPayload: PaymentPayload,
    paymentRequirements: PaymentRequirements,
  ): Promise<VerifyResponse> => {
    try {
      const { data } = await this.kite.x402.verify({
        body: {
          x402Version: paymentPayload.x402Version,
          paymentPayload,
          paymentRequirements,
        },
      });

      return data as VerifyResponse;
    } catch (error) {
      throw failure(error);
    }
  };

  settle = async (
    paymentPayload: PaymentPayload,
    paymentRequirements: PaymentRequirements,
  ): Promise<SettleResponse> => {
    const retries = this.options.pendingRetries ?? 3;

    try {
      for (let attempt = 0; ; attempt++) {
        const { data } = await this.kite.x402.settle({
          body: {
            x402Version: paymentPayload.x402Version,
            paymentPayload,
            paymentRequirements,
          },
        });

        if (data.errorReason !== "settlement_pending" || attempt >= retries) {
          return data as SettleResponse;
        }

        await sleep(PendingMs);
      }
    } catch (error) {
      throw failure(error);
    }
  };

  getSupported = (): Promise<SupportedResponse> => {
    this.supported ??= this.kite.x402
      .supported()
      .then(({ data }) => data as SupportedResponse)
      .catch((error) => {
        this.supported = undefined;
        throw failure(error);
      });

    return this.supported;
  };
}

/**
 * The offers Kite opened for each price, and every offer handed out, so a paid
 * request is matched to the offer it paid even once a newer one replaced it.
 */
export class KiteOffers {
  private answers = new Map<
    string,
    {
      at: number;
      offers: Promise<Map<string, PaymentRequirements>>;
    }
  >();
  private byPayTo = new Map<string, Offer>();

  constructor(readonly kite: Kite) {}

  private keyOf = (price: string, currency: string) => `${price} ${currency}`;

  private fetch = (price: string, currency: string, networks?: string[]) => {
    const key = this.keyOf(price, currency);

    return this.kite.x402
      .offers({
        body: { price, currency, ...(networks ? { networks } : {}) },
      })
      .then(({ data }) => {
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
                network: display ?? { name: accepted.network },
              } satisfies KiteExtra,
            },
          };

          offers.set(accepted.network, requirements);
          this.byPayTo.set(accepted.payTo, {
            requirements,
            key,
            seenAt: Date.now(),
          });
        }

        this.forgetOld();
        return offers;
      });
  };

  private forgetOld = () => {
    const before = Date.now() - OfferMs;
    for (const [payTo, offer] of this.byPayTo) {
      if (offer.seenAt < before) this.byPayTo.delete(payTo);
    }
  };

  /** The current offer on each network for a price, by CAIP-2 network. */
  current = (price: string, currency: string, networks?: string[]) => {
    const key = `${this.keyOf(price, currency)} ${networks?.join(",") ?? "*"}`;
    const cached = this.answers.get(key);
    if (cached && Date.now() - cached.at < OffersMs) {
      return cached.offers;
    }

    const offers = this.fetch(price, currency, networks);
    this.answers.set(key, { at: Date.now(), offers });
    offers.catch(() => {
      if (this.answers.get(key)?.offers === offers) this.answers.delete(key);
    });

    return offers;
  };

  /** The offer a payment was signed for, if this server handed it out for this price. */
  paid = (payTo: string, price: string, currency: string) => {
    const offer = this.byPayTo.get(payTo);
    return offer?.key === this.keyOf(price, currency)
      ? offer.requirements
      : undefined;
  };

  /** Any offer handed out, by its `payTo`. */
  get = (payTo: string) => this.byPayTo.get(payTo)?.requirements;
}

/**
 * x402's `exact` scheme on a Kite network. Kite sets each offer's terms, its
 * `maxTimeoutSeconds` included, from the offer's quote, so they're copied
 * from the offer rather than worked out here.
 */
export class KiteExactScheme implements SchemeNetworkServer {
  readonly scheme = "exact";
  readonly defaultAssetTransferMethod: string;
  readonly paymentFlows: SchemeNetworkServer["paymentFlows"];

  constructor(
    private readonly offers: KiteOffers,
    family: "eip155" | "stellar" | "gno",
  ) {
    // as @x402/evm and @x402/stellar declare them, so routes validate the same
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
    if (!offer) return paymentRequirements;

    return {
      ...paymentRequirements,
      asset: offer.asset,
      amount: offer.amount,
      maxTimeoutSeconds: offer.maxTimeoutSeconds,
      extra: { ...paymentRequirements.extra, ...offer.extra },
    };
  };
}

const familyOf = (network: string) => {
  const family = network.split(":")[0];
  if (family === "eip155" || family === "stellar" || family === "gno") {
    return family;
  }

  return undefined;
};

/** An x402 resource server whose facilitator is Kite. */
export type KiteResourceServer = x402ResourceServer & {
  kite: Kite;
  offers: KiteOffers;
  /** The networks Kite takes x402 on for this app, by CAIP-2 id. */
  networks: Network[];
};

/**
 * x402's resource server, with Kite as its facilitator, Kite's `exact` scheme
 * on each network the app takes x402 on, and the Bazaar and payment-identifier
 * extensions. Pass it to x402's own middleware, such as `@x402/express`.
 */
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

  return Object.assign(server, { kite, offers, networks });
};

const paidFor = (paymentHeader: string | undefined) => {
  if (!paymentHeader) return undefined;

  try {
    return decodePaymentSignatureHeader(paymentHeader).accepted;
  } catch {
    return undefined;
  }
};

/**
 * A route's `accepts`: one `exact` option per Kite network, each priced and
 * paid to the Kite offer open on that network. All the networks' offers come
 * from one call to Kite, shared by every option of a request.
 */
export const kiteAccepts = (
  server: KiteResourceServer,
  options: KiteAcceptsOptions,
) => {
  const price = priceOf(options.price);
  const currency = options.currency.toUpperCase();
  const unknown = options.networks?.find(
    (network) => !server.networks.includes(network as Network),
  );
  if (unknown) {
    throw new Error(`Kite takes no x402 payments on ${unknown} for this app`);
  }

  const networks = options.networks?.length
    ? (options.networks as Network[])
    : server.networks;
  if (!networks.length) {
    throw new Error(
      "This Kite app takes x402 payments on no network: x402 must be on for the chain and for the app",
    );
  }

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
    if (!offer) {
      throw new Error(`Kite has no x402 offer on ${network} at the moment`);
    }

    return offer;
  };

  return networks.map((network) => ({
    scheme: "exact",
    network,
    payTo: async ({ paymentHeader }: { paymentHeader?: string }) =>
      (await offerOn(network, paymentHeader)).payTo,
    price: async ({ paymentHeader }: { paymentHeader?: string }) => {
      const offer = await offerOn(network, paymentHeader);
      return { amount: offer.amount, asset: offer.asset };
    },
  }));
};

export { KiteError };
