import {
  createPublicClient,
  createWalletClient,
  custom,
  erc20Abi,
  fallback,
  http,
  numberToHex,
  type Chain,
  type EIP1193Provider,
} from "viem";
import { type PaymentRequirements } from "@x402/core/types";
import { WalletError, type Wallet } from "./wallet";
import { ExactEvmScheme } from "@x402/evm/exact/client";

const UnrecognizedChain = 4902;
const Rejected = 4001;

const codeOf = (error: unknown) => {
  const code = (error as { code?: unknown })?.code;
  const inner = (
    error as {
      data?: {
        originalError?: {
          code?: unknown;
        };
      };
    }
  )?.data?.originalError?.code;

  return typeof code === "number" ? code : inner;
};

export const chainIdOf = (network: string) => {
  const id = Number(network.slice("eip155:".length));
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new WalletError(`${network} isn't an EVM network`);
  }

  return id;
};

const switchChain = async (provider: EIP1193Provider, chain: Chain) => {
  const current = Number(await provider.request({ method: "eth_chainId" }));
  if (current === chain.id) {
    return;
  }

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [
        {
          chainId: numberToHex(chain.id),
        },
      ],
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

export const evmWallet = (options: {
  name: string;
  icon?: string;
  address: `0x${string}`;
  provider: EIP1193Provider;
  chains: readonly Chain[];
}): Wallet => {
  const { name, icon, address, provider, chains } = options;
  const client = createWalletClient({
    account: address,
    transport: custom(provider),
  });

  const chainOf = (requirements: PaymentRequirements) => {
    const id = chainIdOf(requirements.network);
    const chain = chains.find((candidate) => candidate.id === id);
    if (!chain)
      throw new WalletError(`This wallet can't pay on ${requirements.network}`);

    return chain;
  };

  return {
    name,
    icon,
    address,
    pay: async (requirements) => {
      await switchChain(provider, chainOf(requirements));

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
    balance: async (requirements) => {
      const chain = chainOf(requirements);
      const current = await provider
        .request({ method: "eth_chainId" })
        .catch(() => null);

      // the wallet's RPC only if the public ones fail, as Arc testnet's do in browsers
      const transports = [
        ...chain.rpcUrls.default.http.map((url) => http(url)),
        ...(current && Number(current) === chain.id ? [custom(provider)] : []),
      ];
      if (!transports.length) {
        return null;
      }

      try {
        const client = createPublicClient({
          chain,
          transport: fallback(transports),
        });

        return await client.readContract({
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
