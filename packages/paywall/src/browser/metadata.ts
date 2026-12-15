import { createPublicClient, erc20Abi, fallback, http } from "viem";
import type { PaymentRequired, PaymentRequirements } from "@x402/core/types";
import type { NetworkDisplay, PageConfig } from "../types";
import { networkDisplay } from "./format";
import { chainFor } from "./chains";

export type DisplayIo = {
  chain: (network: string) => Promise<{ name?: string; rpcUrls?: string[] }>;
  token: (
    network: string,
    asset: string,
    rpcUrls: string[],
  ) => Promise<{ symbol?: string; decimals?: number }>;
};

const isEvmAddress = (value: string) => /^0x[0-9a-fA-F]{40}$/.test(value);

const defaultIo: DisplayIo = {
  chain: async (network) => {
    try {
      const chain = await chainFor(network);
      return {
        ...(chain.name && chain.name !== network ? { name: chain.name } : {}),
        rpcUrls: chain.rpcUrls.default.http,
      };
    } catch {
      return {};
    }
  },
  token: async (network, asset, rpcUrls) => {
    if (!isEvmAddress(asset) || !rpcUrls.length) {
      return {};
    }

    try {
      const chain = await chainFor(network);
      const client = createPublicClient({
        chain,
        transport: fallback(rpcUrls.map((url) => http(url))),
      });

      const [decimals, symbol] = await Promise.allSettled([
        client.readContract({
          address: asset as `0x${string}`,
          abi: erc20Abi,
          functionName: "decimals",
        }),
        client.readContract({
          address: asset as `0x${string}`,
          abi: erc20Abi,
          functionName: "symbol",
        }),
      ]);

      return {
        ...(decimals.status === "fulfilled" &&
        typeof decimals.value === "number"
          ? { decimals: decimals.value }
          : {}),
        ...(symbol.status === "fulfilled" &&
        typeof symbol.value === "string" &&
        symbol.value
          ? { symbol: symbol.value }
          : {}),
      };
    } catch {
      return {};
    }
  },
};

const evmFallbackName = (name: string) => /^EVM chain /.test(name);

const resolveOne = async (
  accepted: PaymentRequirements,
  current: NetworkDisplay | undefined,
  io: DisplayIo,
): Promise<NetworkDisplay | undefined> => {
  const network = accepted.network;
  const before = current ?? networkDisplay(network, {});
  const next: NetworkDisplay = { ...before };

  if (network.startsWith("eip155:")) {
    let rpcUrls = next.rpcUrls ?? [];

    if (!current || evmFallbackName(next.name)) {
      try {
        const chain = await io.chain(network);
        if (chain.name) {
          next.name = chain.name;
        }

        if (chain.rpcUrls?.length) {
          rpcUrls = chain.rpcUrls;
        }
      } catch {
        // keep the fallback name
      }
    }

    if (
      rpcUrls.length &&
      (next.decimals === undefined || next.symbol === undefined)
    ) {
      try {
        const token = await io.token(network, accepted.asset, rpcUrls);
        if (token.decimals !== undefined && next.decimals === undefined) {
          next.decimals = token.decimals;
        }

        if (token.symbol && next.symbol === undefined) {
          next.symbol = token.symbol;
        }
      } catch {
        // keep the amounts out rather than show a wrong one
      }
    }
  } else if (network.startsWith("stellar:")) {
    if (next.decimals === undefined) {
      next.decimals = 7;
    }

    if (next.symbol === undefined && accepted.asset === "native") {
      next.symbol = "XLM";
    }
  } else if (network.startsWith("gno:") && accepted.asset === "ugnot") {
    if (next.decimals === undefined) {
      next.decimals = 6;
    }

    if (next.symbol === undefined) {
      next.symbol = "GNOT";
    }
  }

  return JSON.stringify(next) === JSON.stringify(before) ? undefined : next;
};

/**
 * Fills in what the page needs to show an offer that didn't come from Kite:
 * chain names and token symbols/decimals, read from the chain when the offer
 * doesn't carry them. `extra.kite` already has them for Kite's offers.
 */
export const resolveDisplays = async (
  paymentRequired: PaymentRequired,
  config: PageConfig,
  io: DisplayIo = defaultIo,
): Promise<boolean> => {
  const networks = (config.networks ??= {});
  const unique = [
    ...new Map(
      paymentRequired.accepts.map((accepted) => [accepted.network, accepted]),
    ).values(),
  ];

  const resolved = await Promise.all(
    unique.map(async (accepted) => ({
      network: accepted.network,
      display: await resolveOne(accepted, networks[accepted.network], io),
    })),
  );

  let changed = false;
  for (const { network, display } of resolved) {
    if (display) {
      networks[network] = display;
      changed = true;
    }
  }

  return changed;
};
