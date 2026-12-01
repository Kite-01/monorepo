import { StellarWalletsKit } from "@creit.tech/stellar-wallets-kit/sdk";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";
import { stellarNetwork, stellarWallet } from "../wallets/stellar";
import { WalletError, type Family } from "./wallet";

let initialized = false;

const kit = (networkPassphrase: string) => {
  if (!initialized) {
    StellarWalletsKit.init({ modules: defaultModules() });
    initialized = true;
  }

  StellarWalletsKit.setNetwork(networkPassphrase as never);
  return StellarWalletsKit;
};

// Stellar Wallets Kit picks and connects the wallet: Freighter, xBull, Hana…
export const stellar: Family = {
  connect: async (requirements) => {
    const { passphrase } = stellarNetwork(requirements.network);
    const wallets = kit(passphrase);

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
    if (network && network.networkPassphrase !== passphrase) {
      throw new WalletError(
        `Switch your wallet to ${requirements.network === "stellar:testnet" ? "Testnet" : "Mainnet"} and try again`,
      );
    }

    const { productName, productIcon } = wallets.selectedModule;
    return stellarWallet({
      name: productName,
      icon: productIcon,
      address,
      signAuthEntry: (entry, options) => wallets.signAuthEntry(entry, options),
    });
  },
};
