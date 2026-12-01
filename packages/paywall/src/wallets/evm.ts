import type { PaymentRequirements } from "@x402/core/types";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  erc20Abi,
  http,
  numberToHex,
  type Chain,
  type EIP1193Provider,
} from "viem";
import { WalletError, type Wallet } from "./wallet";

const UnrecognizedChain = 4902;
const Rejected = 4001;

const codeOf = (error: unknown) => {
  const code = (error as { code?: unknown })?.code;
  // some wallets wrap the provider error
  const inner = (error as { data?: { originalError?: { code?: unknown } } })
    ?.data?.originalError?.code;
  return typeof code === "number" ? code : inner;
};

export const chainIdOf = (network: string) => {
  const id = Number(network.slice("eip155:".length));
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new WalletError(`${network} isn't an EVM network`);
  }

  return id;
};

// viem's chain list is large, so it's only loaded when a chain is needed
const known = async (id: number) => {
  const chains = await import("viem/chains");
  return (Object.values(chains) as Chain[]).find((chain) => chain?.id === id);
};

/** The chain as wallets and wagmi need it, with viem's public RPC. */
export const chainFor = async (network: string, name?: string) => {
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
    rpcUrls: { default: { http: chain?.rpcUrls.default.http ?? [] } },
  });
};

const switchTo = async (provider: EIP1193Provider, chain: Chain) => {
  const current = Number(await provider.request({ method: "eth_chainId" }));
  if (current === chain.id) {
    return;
  }

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: numberToHex(chain.id) }],
    });
    return;
  } catch (error) {
    if (codeOf(error) === Rejected) {
      throw new WalletError(
        "Switch your wallet's network to pay on this chain",
      );
    }

    if (codeOf(error) !== UnrecognizedChain) {
      throw error;
    }
  }

  const rpcUrl = chain.rpcUrls.default.http[0];
  if (!rpcUrl) {
    throw new WalletError(`Add ${chain.name} to your wallet, then try again`);
  }

  await provider.request({
    method: "wallet_addEthereumChain",
    params: [
      {
        chainId: numberToHex(chain.id),
        chainName: chain.name,
        nativeCurrency: chain.nativeCurrency,
        rpcUrls: [rpcUrl],
        blockExplorerUrls: chain.blockExplorers
          ? [chain.blockExplorers.default.url]
          : undefined,
      },
    ],
  });
};

/**
 * Pays with a connected EIP-1193 wallet: an EIP-3009 authorization, after
 * switching the wallet to the requirements' chain.
 */
export const evmWallet = (options: {
  name: string;
  icon?: string;
  address: `0x${string}`;
  provider: EIP1193Provider;
  /** Chain names by CAIP-2 id, for a wallet that has to add the chain. */
  chainNames?: Record<string, string>;
}): Wallet => {
  const { name, icon, address, provider, chainNames } = options;
  const client = createWalletClient({
    account: address,
    transport: custom(provider),
  });

  const chainOf = (requirements: PaymentRequirements) => {
    return chainFor(requirements.network, chainNames?.[requirements.network]);
  };

  return {
    name,
    icon,
    address,
    pay: async (requirements) => {
      await switchTo(provider, await chainOf(requirements));

      const scheme = new ExactEvmScheme({
        address,
        signTypedData: (message) => {
          return client.signTypedData({
            account: address,
            ...(message as Parameters<typeof client.signTypedData>[0]),
          });
        },
      });

      try {
        const { payload } = await scheme.createPaymentPayload(2, requirements);
        return payload;
      } catch (error) {
        if (codeOf(error) === Rejected) {
          throw new WalletError("You declined the payment in your wallet");
        }

        throw error;
      }
    },
    // read from the chain's public RPC, so the wallet needn't switch to show it
    balance: async (requirements) => {
      const chain = await chainOf(requirements);
      if (!chain.rpcUrls.default.http.length) {
        return null;
      }

      try {
        return await createPublicClient({
          chain,
          transport: http(),
        }).readContract({
          address: requirements.asset as `0x${string}`,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [address],
        });
      } catch {
        return null;
      }
    },
  };
};
