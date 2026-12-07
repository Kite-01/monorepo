import {
  Account,
  Address,
  Contract,
  TransactionBuilder,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import { WalletError, type Wallet } from "./wallet";
import { type SignAuthEntry } from "@stellar/stellar-sdk/contract";
import { ExactStellarScheme } from "@x402/stellar/exact/client";

type StellarNetwork = Record<
  string,
  {
    passphrase: string;
    rpcUrl: string;
  }
>;

const Networks: StellarNetwork = {
  "stellar:testnet": {
    passphrase: "Test SDF Network ; September 2015",
    rpcUrl: "https://soroban-testnet.stellar.org",
  },
  "stellar:pubnet": {
    passphrase: "Public Global Stellar Network ; September 2015",
    rpcUrl: "https://mainnet.sorobanrpc.com",
  },
};

export const stellarNetwork = (network: string) => {
  const known = Networks[network];
  if (!known) {
    throw new WalletError(`${network} isn't a Stellar network this page knows`);
  }

  return known;
};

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
  // a Stellar asset contract's error 13: no trustline, so none of the token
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

export const stellarWallet = (options: {
  name: string;
  icon?: string;
  address: string;
  signAuthEntry: SignAuthEntry;
}): Wallet => {
  const { name, icon, address } = options;

  return {
    name,
    icon,
    address,
    pay: async (requirements) => {
      const network = stellarNetwork(requirements.network);
      const scheme = new ExactStellarScheme(
        {
          address,
          signAuthEntry: async (entry, signOptions) => {
            try {
              return await options.signAuthEntry(entry, {
                networkPassphrase: network.passphrase,
                address,
                ...signOptions,
              });
            } catch (error) {
              throw new WalletError(
                (error as { message?: string }).message ??
                  `${name} didn't sign the payment`,
              );
            }
          },
        },
        { url: network.rpcUrl },
      );

      const { payload } = await scheme.createPaymentPayload(2, requirements);
      return payload;
    },
    balance: async (requirements) => {
      const network = stellarNetwork(requirements.network);

      try {
        return await tokenBalance({
          rpcUrl: network.rpcUrl,
          networkPassphrase: network.passphrase,
          token: requirements.asset,
          address,
        });
      } catch {
        return null;
      }
    },
  };
};
