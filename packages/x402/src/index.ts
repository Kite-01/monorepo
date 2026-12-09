import {
  Kite,
  KiteError,
  type KiteAuth,
  type X402PaymentRequirements,
} from "@kite-01/sdk";
import {
  decodePaymentSignatureHeader,
  encodePaymentRequiredHeader,
  encodePaymentResponseHeader,
} from "@x402/core/http";
import type {
  PaymentPayload,
  PaymentRequired,
  PaymentRequirements,
  SettleResponse,
} from "@x402/core/types";
import {
  declarePaymentIdentifierExtension,
  extractPaymentIdentifier,
} from "@x402/extensions/payment-identifier";

/** Where settled transfers are recorded, so each payment unlocks one request. */
export type SettledStore = {
  has: (transferId: string) => boolean | Promise<boolean>;
  add: (transferId: string) => unknown;
};

export type X402Options = {
  /** Your Kite server, such as https://pay.example.com */
  baseUrl: string;
  /** An API key with the `x402`, `quotes:write` and `Transfer:Read` scopes. */
  auth: KiteAuth;
  /** Per request, in `currency`, such as 0.05. */
  price: number | string;
  /** Any currency Kite prices payment links in, such as USD or GBP. */
  currency: string;
  /** What the route sells, such as "Today's article". It's the 402's `resource.description`. */
  description?: string;
  /** Sent as the 402's `extensions`, such as `bazaar` discovery info. */
  extensions?: Record<string, unknown>;
  /** Limit offers to these CAIP-2 networks. */
  networks?: string[];
  /** Bazaar metadata for the protected resource. */
  serviceName?: string;
  tags?: string[];
  iconUrl?: string;
  /** Require the client to provide a payment id. Defaults to false. */
  requirePaymentId?: boolean;
  /** Lets a request through without paying. */
  free?: (request: Request) => boolean;
  /** Defaults to an in-memory set. */
  settled?: SettledStore;
  /** Answers a browser with this page instead of JSON, so a person can pay too. */
  paywall?: Paywall;
};

/** How a paywall shows a chain, from what Kite knows about it. */
export type PaywallNetwork = {
  name: string;
  icon?: string;
  /** The token amounts are in, such as USDC. */
  symbol?: string;
  decimals?: number;
};

/** What the middleware tells the paywall about each unpaid browser request. */
export type PaywallRequest = {
  price: string;
  currency: string;
  networks: Record<string, PaywallNetwork>;
};

/** Renders the 402 a browser gets, such as `paywall()` from `@kite-01/paywall`. */
export type Paywall = {
  generateHtml: (
    paymentRequired: PaymentRequired,
    config: PaywallRequest,
  ) => string;
};

/** Send `response` as it is, or run the route and add `headers` to its response. */
export type X402Result =
  | { response: Response; headers?: never }
  | { headers: Record<string, string>; response?: never };

type Chain = {
  network: `${string}:${string}`;
  chainId: string;
  asset: string;
  display: PaywallNetwork;
};

type Offer = {
  transferId: string;
  requirements: X402PaymentRequirements;
};

const RestMs = 60_000; // a chain whose quote Kite refuses sits out this long before it's priced again
const ChainsMs = 60_000; // how long the app's x402 chains are used before they're listed again
const RetryMs = 5 * 60_000; // how long after paying a request can be retried with the same payment id

const json = (status: number, body: unknown, headers: HeadersInit = {}) => {
  const response = new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });

  for (const [name, value] of new Headers(headers)) {
    response.headers.set(name, value);
  }

  return response;
};

// as @x402/core tells a browser from an x402 client
const isBrowser = (request: Request) => {
  const accept = request.headers.get("accept") ?? "";
  const userAgent = request.headers.get("user-agent") ?? "";
  return accept.includes("text/html") && userAgent.includes("Mozilla");
};

const refused = (error: unknown) => {
  return error instanceof KiteError && error.status !== undefined;
};

export const x402 = (options: X402Options) => {
  const price = String(options.price);
  if (!/^\d+(\.\d+)?$/.test(price) || Number(price) <= 0) {
    throw new Error(`price must be a positive amount, got ${price}`);
  }

  const currency = options.currency.toUpperCase();

  const kite = new Kite({
    baseUrl: options.baseUrl.replace(/\/$/, ""),
    auth: options.auth,
  });

  const settled = options.settled ?? new Set<string>();
  const offers = new Map<string, Promise<Offer>>();
  const resting = new Map<string, number>();

  let pricing: Promise<Chain[]> | undefined;
  let pricedAt = 0;

  const open = (chain: Chain) => {
    const opening = (async () => {
      const { data: quote } = await kite.quotes.create({
        body: {
          chainId: chain.chainId,
          sourceTokenAddress: chain.asset,
          currency,
          price,
          channel: "x402",
          meta: {
            x402: {
              price,
              currency,
            },
          },
        },
      });

      const { data: transfer } = await kite.x402.pay({
        body: {
          quoteId: quote.id,
        },
      });

      const { data: requirements } = await kite.x402.requirements({
        path: {
          id: transfer.id,
        },
      });

      return {
        transferId: transfer.id,
        requirements,
      };
    })();

    offers.set(chain.network, opening);

    opening.catch((error) => {
      if (offers.get(chain.network) === opening) {
        offers.delete(chain.network);
      }

      if (refused(error)) {
        resting.set(chain.network, Date.now() + RestMs);
        console.warn(
          `[@kite-01/x402] Not offering ${chain.network} for now: ${(error as Error).message}`,
        );
      }
    });

    return opening;
  };

  const offer = async (chain: Chain): Promise<X402PaymentRequirements> => {
    if ((resting.get(chain.network) ?? 0) > Date.now()) {
      throw new Error(`${chain.network} is resting`);
    }

    const current = offers.get(chain.network);
    if (!current) {
      return (await open(chain)).requirements;
    }

    try {
      const { transferId } = await current;
      const { data } = await kite.x402.requirements({
        path: {
          id: transferId,
        },
      });

      return data;
    } catch (error) {
      if (!refused(error)) throw error;
      if (offers.get(chain.network) === current) {
        return (await open(chain)).requirements;
      }

      return offer(chain);
    }
  };

  const listChains = async () => {
    const [{ data: chains }, { data: supported }] = await Promise.all([
      kite.chains.list(),
      kite.x402.supported(),
    ]);

    const x402Chains = chains.data.flatMap((chain): Chain[] => {
      const token = chain.settlementToken;
      const accepted = supported.kinds.some(
        (kind) =>
          kind.network === chain.caip2Id &&
          kind.extra?.asset === token?.address,
      );

      if (!token || !accepted) {
        return [];
      }

      if (!/^[a-z0-9-]{3,8}:[a-zA-Z0-9_-]{1,32}$/.test(chain.caip2Id)) {
        throw new Error(
          `Kite returned an invalid CAIP-2 network identifier: ${chain.caip2Id}`,
        );
      }

      return [
        {
          network: chain.caip2Id as `${string}:${string}`,
          chainId: chain.id,
          asset: token.address,
          display: {
            name: chain.name,
            icon: chain.icon,
            symbol: token.symbol,
            decimals: token.decimals,
          },
        },
      ];
    });

    if (options.networks) {
      const unsupported = options.networks.find(
        (network) => !x402Chains.some((chain) => chain.network === network),
      );
      if (unsupported) {
        throw new Error(
          `Requested network ${unsupported} is not an x402 chain for this Kite app`,
        );
      }
    }

    const selected = options.networks
      ? x402Chains.filter((chain) => options.networks!.includes(chain.network))
      : x402Chains;

    if (!selected.length) {
      throw new Error(
        "This Kite app takes x402 payments on no chain: x402 must be on for the chain, the app and the app's allowed chains, and the app must turn it on per chain",
      );
    }

    return selected;
  };

  const transferFor = async (payTo: string) => {
    try {
      const { data } = await kite.transfers.getByPayinAddress({
        path: {
          address: payTo,
        },
      });

      return data;
    } catch (error) {
      if (error instanceof KiteError && error.status === 404) {
        return undefined;
      }

      throw error;
    }
  };

  const paymentRequired = async (request: Request, error?: string) => {
    const chains = await pricing!;
    const accepts = await Promise.allSettled(chains.map(offer));
    const required: PaymentRequired = {
      x402Version: 2,
      ...(error ? { error } : {}),
      resource: {
        url: request.url,
        ...(options.description ? { description: options.description } : {}),
        ...(options.serviceName ? { serviceName: options.serviceName } : {}),
        ...(options.tags ? { tags: options.tags } : {}),
        ...(options.iconUrl ? { iconUrl: options.iconUrl } : {}),
      },
      accepts: accepts.flatMap((result) =>
        result.status === "fulfilled"
          ? [result.value as PaymentRequirements]
          : [],
      ),
      extensions: {
        ...options.extensions,
        "payment-identifier": declarePaymentIdentifierExtension(
          options.requirePaymentId ?? false,
        ),
      },
    };

    if (!required.accepts.length) {
      throw new Error("No chain has an open x402 offer", {
        cause: accepts.find((result) => result.status === "rejected")?.reason,
      });
    }

    return { required, chains };
  };

  const challenge = async (request: Request, error?: string) => {
    const { required, chains } = await paymentRequired(request, error);
    const headers = {
      "PAYMENT-REQUIRED": encodePaymentRequiredHeader(required),
    };

    if (options.paywall && isBrowser(request)) {
      const html = options.paywall.generateHtml(required, {
        price,
        currency,
        networks: Object.fromEntries(
          chains.map((chain) => [chain.network, chain.display]),
        ),
      });

      return {
        response: new Response(html, {
          status: 402,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-store",
            ...headers,
          },
        }),
      };
    }

    return {
      response: json(402, required, headers),
    };
  };

  // the same signed payment, retried soon after with its id
  const retry = async (
    payment: PaymentPayload,
    paymentId: string | null,
  ): Promise<X402Result | undefined> => {
    const transfer = await transferFor(payment.accepted.payTo);
    const settledAt = transfer?.x402SettledAt
      ? Date.parse(transfer.x402SettledAt)
      : NaN;

    if (
      !paymentId ||
      paymentId !== transfer?.x402PaymentId ||
      !(Date.now() - settledAt < RetryMs)
    ) {
      return undefined;
    }

    const result = await kite.x402
      .settle({
        body: {
          x402Version: payment.x402Version,
          paymentPayload: payment,
          paymentRequirements: payment.accepted,
        },
      })
      .then(({ data }) => data)
      .catch((error) => {
        if (error instanceof KiteError && error.status === 409)
          return undefined;
        throw error;
      });

    if (!result?.success) return undefined;

    return {
      headers: {
        "PAYMENT-RESPONSE": encodePaymentResponseHeader(
          result as SettleResponse,
        ),
      },
    };
  };

  const settle = async (request: Request, payment: PaymentPayload) => {
    const accepted = payment.accepted;
    const transfer = await transferFor(accepted.payTo);

    // As x402 servers match a payment's amount to the route's, so another price is refused.
    const route = transfer?.quote.meta?.x402 as
      { price?: string; currency?: string } | undefined;

    if (!transfer || route?.price !== price || route.currency !== currency) {
      return challenge(request, "This payment isn't for this resource");
    }

    const paymentId = extractPaymentIdentifier(payment);
    if (await settled.has(transfer.id)) {
      return (
        (await retry(payment, paymentId)) ??
        challenge(request, "This payment has already been used")
      );
    }

    if (options.requirePaymentId && !paymentId) {
      return {
        response: json(400, {
          error: "This resource requires a payment-identifier id",
        }),
      };
    }

    const { required } = await paymentRequired(request);

    const body = {
      x402Version: payment.x402Version,
      paymentPayload: payment,
      paymentRequirements: accepted,
      resource: {
        ...required.resource,
        ...(options.description ? { description: options.description } : {}),
        ...(options.serviceName ? { serviceName: options.serviceName } : {}),
        ...(options.tags ? { tags: options.tags } : {}),
        ...(options.iconUrl ? { iconUrl: options.iconUrl } : {}),
        accepts: required.accepts,
        extensions: required.extensions ?? {},
      },
    };

    const { data: verified } = await kite.x402.verify({ body });
    if (!verified.isValid) {
      return challenge(
        request,
        verified.invalidMessage ?? verified.invalidReason ?? "Invalid payment",
      );
    }

    let { data: result } = await kite.x402.settle({ body });
    if (result.errorReason === "settlement_pending") {
      ({ data: result } = await kite.x402.settle({ body }));
    }

    const header = {
      "PAYMENT-RESPONSE": encodePaymentResponseHeader(result as SettleResponse),
    };

    if (result.errorReason === "settlement_pending") {
      return {
        response: json(402, {}, header),
      };
    }

    if (!result.success) {
      return challenge(
        request,
        result.errorMessage ?? result.errorReason ?? "Settlement failed",
      );
    }

    if (await settled.has(transfer.id)) {
      return (
        (await retry(payment, paymentId)) ??
        challenge(request, "This payment has already been used")
      );
    }

    await settled.add(transfer.id);

    return {
      headers: header,
    };
  };

  return async (request: Request): Promise<X402Result> => {
    if (options.free?.(request)) return { headers: {} };
    if (!pricing || Date.now() - pricedAt > ChainsMs) {
      pricedAt = Date.now();
      pricing = listChains();
      pricing.catch((error) => {
        if (error instanceof KiteError) pricing = undefined;
      });
    }

    const signature = request.headers.get("PAYMENT-SIGNATURE");
    if (!signature) {
      return challenge(request);
    }

    let payment: PaymentPayload;

    try {
      payment = decodePaymentSignatureHeader(signature);
    } catch {
      return challenge(request, "Invalid PAYMENT-SIGNATURE header");
    }

    if (payment.x402Version !== 2 || !payment.accepted) {
      return challenge(request, "Only x402 version 2 payments are accepted");
    }

    try {
      return await settle(request, payment);
    } catch (error) {
      if (refused(error)) {
        if (error instanceof KiteError && error.status === 409) {
          return {
            response: json(409, {
              error: {
                code: error.code,
                message: error.message,
              },
            }),
          };
        }

        return challenge(request, (error as Error).message);
      }

      throw error;
    }
  };
};
