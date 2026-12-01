import { ExactEvmScheme } from "@x402/evm/exact/client";
import type { PaymentRequirements } from "@x402/core/types";
import {
  createPublicClient,
  createWalletClient,
  custom,
  erc20Abi,
  http,
  defineChain,
  numberToHex,
  type Chain,
  type EIP1193Provider,
} from "viem";
import {
  WalletError,
  type ConnectContext,
  type Family,
  type Wallet,
} from "./wallet";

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

// viem's chain list is large, so it's only loaded for a chain the wallet lacks
const known = async (id: number) => {
  const chains = await import("viem/chains");
  return (Object.values(chains) as Chain[]).find((chain) => chain?.id === id);
};

const switchTo = async (
  provider: EIP1193Provider,
  id: number,
  context: ConnectContext,
  network: string,
) => {
  const current = Number(await provider.request({ method: "eth_chainId" }));
  if (current === id) {
    return;
  }

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: numberToHex(id) }],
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

  const chain = await known(id);
  const display = context.config.networks?.[network];
  const rpcUrl =
    context.config.rpcUrls?.[network] ?? chain?.rpcUrls.default.http[0];
  if (!chain && !rpcUrl) {
    throw new WalletError(
      `Add ${display?.name ?? network} to your wallet, then try again`,
    );
  }

  await provider.request({
    method: "wallet_addEthereumChain",
    params: [
      {
        chainId: numberToHex(id),
        chainName: display?.name ?? chain?.name ?? network,
        nativeCurrency: chain?.nativeCurrency ?? {
          name: "Ether",
          symbol: "ETH",
          decimals: 18,
        },
        rpcUrls: [rpcUrl!],
        blockExplorerUrls: chain?.blockExplorers
          ? [chain.blockExplorers.default.url]
          : undefined,
      },
    ],
  });
};

/** The chain as wagmi and the wallet need it: viem's, or one built from the paywall's config. */
export const chainFor = async (network: string, context: ConnectContext) => {
  const id = chainIdOf(network);
  const chain = await known(id);
  const display = context.config.networks?.[network];
  const rpcUrl = context.config.rpcUrls?.[network];

  return defineChain({
    ...chain,
    id,
    name: display?.name ?? chain?.name ?? network,
    nativeCurrency: chain?.nativeCurrency ?? {
      name: "Ether",
      symbol: "ETH",
      decimals: 18,
    },
    rpcUrls: {
      default: {
        http: rpcUrl ? [rpcUrl] : (chain?.rpcUrls.default.http ?? []),
      },
    },
  });
};

/** Signs x402 payments with a connected EIP-1193 wallet, on the requirements' chain. */
export const walletFor = (
  connected: {
    name: string;
    address: `0x${string}`;
    provider: EIP1193Provider;
  },
  context: ConnectContext,
): Wallet => {
  const { name, address, provider } = connected;
  const client = createWalletClient({
    account: address,
    transport: custom(provider),
  });

  return {
    name,
    address,
    pay: async (accepted) => {
      await switchTo(
        provider,
        chainIdOf(accepted.network),
        context,
        accepted.network,
      );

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
        const { payload } = await scheme.createPaymentPayload(2, accepted);
        return payload;
      } catch (error) {
        if (codeOf(error) === Rejected) {
          throw new WalletError("You declined the payment in your wallet");
        }

        throw error;
      }
    },
    // from the chain's public RPC, so the wallet needn't switch to show it
    balance: async (accepted) => {
      const chain = await chainFor(accepted.network, context);
      if (!chain.rpcUrls.default.http.length) return null;

      try {
        return await createPublicClient({
          chain,
          transport: http(),
        }).readContract({
          address: accepted.asset as `0x${string}`,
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

export const evm: Family = {
  // RainbowKit, set up as on Kite's checkout, picks and connects the wallet
  connect: async (requirements: PaymentRequirements, context) => {
    const [{ connectWithRainbowKit }, chain] = await Promise.all([
      import("./rainbow"),
      chainFor(requirements.network, context),
    ]);

    const connected = await connectWithRainbowKit({
      chain,
      appName: context.config.appName ?? "Kite",
      stylesheet: `${context.assets}rainbowkit.css`,
    });

    return connected ? walletFor(connected, context) : null;
  },
};
