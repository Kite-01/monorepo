import {
  decodePaymentRequiredHeader,
  encodePaymentSignatureHeader,
} from "@x402/core/http";
import {
  appendPaymentIdentifierToExtensions,
  extractPaymentIdentifier,
} from "@x402/extensions/payment-identifier";
import { KiteError } from "@kite-01/sdk";
import { vi } from "vitest";

const token = (id: string, address: string, decimals: number) => {
  return {
    id,
    address,
    decimals,
    symbol: id.split("-")[0]!.toUpperCase(),
  };
};

const chains = [
  {
    id: "stellar",
    caip2Id: "stellar:testnet",
    name: "Stellar Testnet",
    icon: "https://icons.test/stellar.png",
    settlementToken: token("usdc-xlm", "CUSDC", 7),
    usdPeggedToken: token("usdc-xlm", "CUSDC", 7),
  },
  {
    id: "base",
    caip2Id: "eip155:84532",
    name: "Base Sepolia",
    icon: "https://icons.test/base.png",
    settlementToken: token("usdc-base", "0xusdc", 6),
    usdPeggedToken: token("usdc-base", "0xusdc", 6),
  },
  {
    id: "gno",
    caip2Id: "gno:test",
    name: "Gno.land",
    icon: "https://icons.test/gno.png",
    settlementToken: token("gnot", "ugnot", 6),
    usdPeggedToken: token("tusd", "tusd", 6),
  },
];

export const options = {
  baseUrl: "https://kite.test/",
  price: 0.05,
  currency: "USD",
  auth: {
    apiKeyId: "key",
    privateKey: "secret",
  },
};

export const conflict = (message: string) => {
  return new KiteError(message, 409, "PreconditionFailed");
};

const rates: Record<string, number> = {
  stellar: 1,
  base: 1,
  gno: 10,
};

type Quote = {
  chainId: string;
  amount: string;
  meta?: Record<string, unknown>;
};

export const stubKite = () => {
  const transfers = new Map<string, Quote>();
  const quotes = new Map<string, Quote>();
  const references = new Set<string>();
  const settled = new Map<
    string,
    {
      x402PaymentId: string | null;
      x402Payer: string;
      x402BlockchainHash: string;
      x402SettledAt: string;
      signed: string;
    }
  >();

  const requirements = (id: string) => {
    const transfer = transfers.get(id)!;
    const chain = chains.find((c) => c.id === transfer.chainId)!;
    return {
      scheme: "exact",
      network: chain.caip2Id,
      asset: chain.settlementToken.address,
      amount: transfer.amount,
      payTo: `pay-${id}`,
      maxTimeoutSeconds: 300,
      extra: {},
    };
  };

  return {
    chains: {
      list: vi.fn(async () => ({ data: { data: chains } })),
    },
    quotes: {
      create: vi.fn(async ({ body }) => {
        // Kite keeps quote references unique per app.
        if (body.reference && references.has(body.reference)) {
          throw new KiteError("Resource already exists", 409, "Conflict");
        }
        references.add(body.reference);

        const id = `quote-${quotes.size + 1}`;
        const chain = chains.find((c) => c.id === body.chainId)!;
        const amount =
          Number(body.price) *
          10 ** chain.settlementToken.decimals *
          rates[chain.id]!;

        quotes.set(id, {
          chainId: body.chainId,
          amount: String(Math.round(amount)),
          meta: body.meta,
        });

        return { data: { id } };
      }),
    },
    transfers: {
      getByPayinAddress: vi.fn(async ({ path }) => {
        const id = path.address.replace(/^pay-/, "");
        const transfer = transfers.get(id);
        if (!transfer) {
          throw new KiteError("Transfer not found", 404, "NotFound");
        }

        return {
          data: {
            id,
            ...settled.get(id),
            quote: {
              meta: transfer.meta ?? null,
            },
          },
        };
      }),
    },
    x402: {
      supported: vi.fn(async () => ({
        data: {
          kinds: chains.map((c) => ({
            x402Version: 2,
            scheme: "exact",
            network: c.caip2Id,
            extra: { asset: c.settlementToken.address },
          })),
        },
      })),
      pay: vi.fn(async ({ body }) => {
        const id = `transfer-${transfers.size + 1}`;
        transfers.set(id, quotes.get(body.quoteId)!);
        return { data: { id } };
      }),
      requirements: vi.fn(async ({ path }) => ({
        data: requirements(path.id),
      })),
      verify: vi.fn(async () => ({ data: { isValid: true } })),
      settle: vi.fn(async ({ body }): Promise<{ data: object }> => {
        const id = body.paymentRequirements.payTo.replace(/^pay-/, "");
        const signed = JSON.stringify(body.paymentPayload.payload);
        const prior = settled.get(id);

        // Kite only answers a settled transfer again for the payment it took
        if (prior && prior.signed !== signed) {
          throw conflict("Transfer already has a reserved x402 authorization");
        }

        if (!prior) {
          settled.set(id, {
            x402PaymentId: extractPaymentIdentifier(body.paymentPayload),
            x402Payer: "payer",
            x402BlockchainHash: "0xhash",
            x402SettledAt: new Date().toISOString(),
            signed,
          });
        }

        return {
          data: {
            success: true,
            transaction: "0xhash",
            network: body.paymentRequirements.network,
            payer: "payer",
          },
        };
      }),
    },
  };
};

export type StubKite = ReturnType<typeof stubKite>;

export const offersOf = (response: Response) => {
  return decodePaymentRequiredHeader(response.headers.get("PAYMENT-REQUIRED")!);
};

export const paymentFor = (
  response: Response,
  network = "stellar:testnet",
  paymentId?: string,
) => {
  const required = offersOf(response);
  const accepted = required.accepts.find((offer) => offer.network === network)!;
  const extensions = structuredClone(required.extensions ?? {});
  if (paymentId) {
    appendPaymentIdentifierToExtensions(extensions, paymentId);
  }

  return encodePaymentSignatureHeader({
    x402Version: 2,
    accepted,
    payload: { transaction: "signed" },
    extensions,
  });
};
