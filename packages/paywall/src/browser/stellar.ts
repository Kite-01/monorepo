import { StellarWalletsKit } from "@creit.tech/stellar-wallets-kit/sdk";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";
import { ExactStellarScheme } from "@x402/stellar/exact/client";
import { WalletError, type Family } from "./wallet";

const Passphrases: Record<string, string> = {
  "stellar:testnet": "Test SDF Network ; September 2015",
  "stellar:pubnet": "Public Global Stellar Network ; September 2015",
};

// The public RPC Stellar lists that answers browsers. Set `rpcUrls` for your own.
const MainnetRpcUrl = "https://mainnet.sorobanrpc.com";

let initialized = false;

const kit = (networkPassphrase: string) => {
  if (!initialized) {
    StellarWalletsKit.init({ modules: defaultModules() });
    initialized = true;
  }

  StellarWalletsKit.setNetwork(networkPassphrase as never);
  return StellarWalletsKit;
};

export const passphraseOf = (network: string) => {
  const passphrase = Passphrases[network];
  if (!passphrase) {
    throw new WalletError(`${network} isn't a Stellar network this page knows`);
  }

  return passphrase;
};

export const stellar: Family = {
  connect: async (requirements, context) => {
    const networkPassphrase = passphraseOf(requirements.network);
    const wallets = kit(networkPassphrase);

    let address: string;
    try {
      ({ address } = await wallets.authModal());
    } catch (error) {
      // the payer closed the modal
      if ((error as { code?: number }).code === -1) {
        return null;
      }

      throw new WalletError(
        (error as { message?: string }).message ?? String(error),
      );
    }

    // not every wallet reports its network
    const network = await wallets.getNetwork().catch(() => null);
    if (network && network.networkPassphrase !== networkPassphrase) {
      throw new WalletError(
        `Switch your wallet to ${requirements.network === "stellar:testnet" ? "Testnet" : "Mainnet"} and try again`,
      );
    }

    const name = wallets.selectedModule.productName;

    return {
      name,
      address,
      pay: async (accepted) => {
        const rpcUrl =
          context.config.rpcUrls?.[accepted.network] ??
          (accepted.network === "stellar:pubnet" ? MainnetRpcUrl : undefined);

        const scheme = new ExactStellarScheme(
          {
            address,
            signAuthEntry: async (entry, options) => {
              try {
                return await wallets.signAuthEntry(entry, {
                  networkPassphrase,
                  address,
                  ...options,
                });
              } catch (error) {
                throw new WalletError(
                  (error as { message?: string }).message ??
                    `${name} didn't sign the payment`,
                );
              }
            },
          },
          rpcUrl ? { url: rpcUrl } : undefined,
        );

        const { payload } = await scheme.createPaymentPayload(2, accepted);
        return payload;
      },
    };
  },
};
