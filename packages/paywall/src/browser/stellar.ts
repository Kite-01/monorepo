import { StellarWalletsKit } from "@creit.tech/stellar-wallets-kit/sdk";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";
import {
  Account,
  Address,
  Contract,
  TransactionBuilder,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import { ExactStellarScheme } from "@x402/stellar/exact/client";
import { WalletError, type Family } from "./wallet";

const Passphrases: Record<string, string> = {
  "stellar:testnet": "Test SDF Network ; September 2015",
  "stellar:pubnet": "Public Global Stellar Network ; September 2015",
};

// The public RPCs that answer browsers. Set `rpcUrls` for your own.
const MainnetRpcUrl = "https://mainnet.sorobanrpc.com";
const TestnetRpcUrl = "https://soroban-testnet.stellar.org";

/** A token's balance, from simulating its contract's `balance`; nothing is signed or sent. */
export const tokenBalance = async (options: {
  rpcUrl: string;
  networkPassphrase: string;
  token: string;
  address: string;
}) => {
  const server = new rpc.Server(options.rpcUrl);
  const tx = new TransactionBuilder(new Account(options.address, "0"), {
    fee: "100",
    networkPassphrase: options.networkPassphrase,
  })
    .addOperation(
      new Contract(options.token).call(
        "balance",
        Address.fromString(options.address).toScVal(),
      ),
    )
    .setTimeout(30)
    .build();

  const simulated = await server.simulateTransaction(tx);
  // a Stellar asset contract's error 13: the account has no trustline, so none of it
  if (
    rpc.Api.isSimulationError(simulated) &&
    simulated.error.includes("Error(Contract, #13)")
  ) {
    return 0n;
  }

  if (!rpc.Api.isSimulationSuccess(simulated) || !simulated.result) {
    return null;
  }

  return BigInt(scValToNative(simulated.result.retval) as bigint | number);
};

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
    const rpcUrlOf = (network: string) =>
      context.config.rpcUrls?.[network] ??
      (network === "stellar:pubnet" ? MainnetRpcUrl : TestnetRpcUrl);

    return {
      name,
      address,
      balance: async (accepted) => {
        try {
          return await tokenBalance({
            rpcUrl: rpcUrlOf(accepted.network),
            networkPassphrase,
            token: accepted.asset,
            address,
          });
        } catch {
          return null;
        }
      },
      pay: async (accepted) => {
        const rpcUrl = rpcUrlOf(accepted.network);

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
          { url: rpcUrl },
        );

        const { payload } = await scheme.createPaymentPayload(2, accepted);
        return payload;
      },
    };
  },
};
