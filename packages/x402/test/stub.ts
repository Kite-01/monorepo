import { vi } from "vitest";

export const USDC = "0x036CbD53842c5426634e9294593f2b4f8D6B9b28";

const networks = {
  "eip155:84532": {
    name: "Base Sepolia",
    icon: "https://icons.test/base.png",
    symbol: "USDC",
    decimals: 6,
    rpcUrls: ["https://sepolia.base.org"],
  },
  "stellar:testnet": {
    name: "Stellar Testnet",
    icon: "https://icons.test/stellar.png",
    symbol: "USDC",
    decimals: 7,
    rpcUrls: [],
  },
};

export const options = {
  baseUrl: "https://kite.test/",
  auth: {
    apiKeyId: "key",
    privateKey: "secret",
  },
};

type Body = Record<string, any>;

/** A Kite server that opens one offer per network for each price, numbered so a renewal changes `payTo`. */
export const stubKite = () => {
  let opened = 0;
  const offers = new Map<string, number>();

  const offerFor = (network: keyof typeof networks, price: string) => {
    const key = `${network} ${price}`;
    if (!offers.has(key)) offers.set(key, ++opened);
    const id = offers.get(key)!;
    const evm = network.startsWith("eip155");

    return {
      scheme: "exact" as const,
      network,
      asset: evm ? USDC : "CUSDC",
      amount: String(
        Math.round(Number(price) * 10 ** networks[network].decimals),
      ),
      payTo: evm
        ? `0x${id.toString(16).padStart(40, "0")}`
        : `G${"A".repeat(54)}${id}`,
      maxTimeoutSeconds: 120,
      extra: evm ? { name: "USDC", version: "2" } : { areFeesSponsored: true },
    };
  };

  const stub = {
    renew: () => offers.clear(),
    x402: {
      supported: vi.fn(async () => ({
        data: {
          kinds: Object.keys(networks).map((network) => ({
            x402Version: 2,
            scheme: "exact",
            network,
            extra: {},
          })),
          extensions: ["bazaar", "payment-identifier"],
          signers: {},
        },
      })),
      offers: vi.fn(async ({ body }: { body: Body }) => {
        const asked = (body.networks ?? Object.keys(networks)) as Array<
          keyof typeof networks
        >;
        return {
          data: {
            accepts: asked.map((network) => offerFor(network, body.price)),
            networks: Object.fromEntries(
              asked.map((network) => [network, networks[network]]),
            ),
          },
        };
      }),
      verify: vi.fn(async ({ body }: { body: Body }) => ({
        data: {
          isValid: true,
          payer: body.paymentPayload.payload.authorization?.from,
        },
      })),
      settle: vi.fn(async ({ body }: { body: Body }) => ({
        data: {
          success: true,
          payer: body.paymentPayload.payload.authorization?.from,
          transaction: "0xsettled",
          network: body.paymentRequirements.network,
        },
      })),
    },
  };

  return stub;
};

export type StubKite = ReturnType<typeof stubKite>;
