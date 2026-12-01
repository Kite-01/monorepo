import { ExactEvmScheme } from "@x402/evm/exact/client";
import type { PaymentRequirements } from "@x402/core/types";
import {
  createWalletClient,
  custom,
  getAddress,
  numberToHex,
  type Chain,
  type EIP1193Provider,
} from "viem";
import { WalletError, type ConnectContext, type Family } from "./wallet";

type Announced = {
  info: { uuid: string; name: string; icon: string; rdns: string };
  provider: EIP1193Provider;
};

const UnrecognizedChain = 4902;
const Rejected = 4001;

const codeOf = (error: unknown) => {
  const code = (error as { code?: unknown })?.code;
  // some wallets wrap the provider error
  const inner = (error as { data?: { originalError?: { code?: unknown } } })
    ?.data?.originalError?.code;
  return typeof code === "number" ? code : inner;
};

/** Injected wallets that announce themselves (EIP-6963), or `window.ethereum`. */
export const discover = async (target: Window = window) => {
  const found = new Map<string, Announced>();
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<Announced>).detail;
    if (detail?.info?.uuid && detail.provider) {
      found.set(detail.info.uuid, detail);
    }
  };

  target.addEventListener("eip6963:announceProvider", listener);
  target.dispatchEvent(new Event("eip6963:requestProvider"));
  // wallets answer synchronously; one tick lets slower ones in
  await new Promise((resolve) => setTimeout(resolve, 50));
  target.removeEventListener("eip6963:announceProvider", listener);

  if (found.size) {
    return [...found.values()];
  }

  const injected = (target as { ethereum?: EIP1193Provider }).ethereum;
  return injected
    ? [
        {
          info: {
            uuid: "injected",
            name: "Browser wallet",
            icon: "",
            rdns: "",
          },
          provider: injected,
        },
      ]
    : [];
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

export const evm: Family = {
  connect: async (requirements: PaymentRequirements, context) => {
    const id = chainIdOf(requirements.network);
    const wallets = await discover();
    if (!wallets.length) {
      throw new WalletError(
        "No EVM wallet found. Install one, such as MetaMask or Rabby, and reload",
      );
    }

    let chosen = wallets[0]!;
    if (wallets.length > 1) {
      const option = await context.choose(
        wallets.map(({ info }) => ({
          id: info.uuid,
          name: info.name,
          icon: info.icon || undefined,
        })),
      );
      if (!option) {
        return null;
      }

      chosen = wallets.find(({ info }) => info.uuid === option.id)!;
    }

    const { provider } = chosen;
    let accounts: string[];
    try {
      accounts = (await provider.request({
        method: "eth_requestAccounts",
      })) as string[];
    } catch (error) {
      if (codeOf(error) === Rejected) {
        return null;
      }

      throw error;
    }

    if (!accounts[0]) {
      throw new WalletError(`${chosen.info.name} shared no account`);
    }

    const address = getAddress(accounts[0]);
    const client = createWalletClient({
      account: address,
      transport: custom(provider),
    });

    return {
      name: chosen.info.name,
      address,
      pay: async (accepted) => {
        await switchTo(provider, id, context, accepted.network);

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
    };
  },
};
