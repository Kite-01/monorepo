import { defineChain, type Chain } from "viem";
import { chainIdOf } from "../wallets/evm";

// viem's chain list is large, so it's only loaded when a chain is needed
const known = async (id: number) => {
  const chains = await import("viem/chains");
  return (Object.values(chains) as Chain[]).find((chain) => chain?.id === id);
};

/** The chain as wallets and wagmi need it, with a public RPC. */
export const chainFor = async (
  network: string,
  name?: string,
  rpcUrls?: string[],
) => {
  const id = chainIdOf(network);
  const chain = await known(id);

  return defineChain({
    ...chain,
    id,
    name: name ?? chain?.name ?? network,
    nativeCurrency: chain?.nativeCurrency ?? {
      name: "Ether",
      symbol: "ETH",
      decimals: 18,
    },
    rpcUrls: {
      default: {
        http: rpcUrls?.length ? rpcUrls : (chain?.rpcUrls.default.http ?? []),
      },
    },
  });
};
