import type { PaymentRequirements } from "@x402/core/types";
import { WalletError, type Family } from "./wallet";

type AdenaResponse<T = Record<string, unknown>> = {
  status: "success" | "failure";
  type: string;
  message: string;
  data: T;
};

type Message = { type: string; value: Record<string, unknown> };

/** The parts of Adena's injected API the paywall uses. */
export type Adena = {
  AddEstablish: (name: string) => Promise<AdenaResponse>;
  GetAccount: () => Promise<
    AdenaResponse<{ address: string; chainId: string; coins?: string }>
  >;
  AddNetwork: (network: {
    chainId: string;
    chainName: string;
    rpcUrl: string;
  }) => Promise<AdenaResponse>;
  SwitchNetwork: (chainId: string) => Promise<AdenaResponse>;
  /** Signs without broadcasting: the facilitator broadcasts it. */
  SignTx: (tx: {
    messages: Message[];
    gasFee: number;
    gasWanted: number;
    memo?: string;
  }) => Promise<AdenaResponse<{ encodedTransaction: string }>>;
};

// what Kite's checkout pays a bank send with
const GasFee = 100_000;
const GasWanted = 10_000_000;
const Denomination = "ugnot";

const ok = <T>(response: AdenaResponse<T>) => {
  if (response.status !== "success") {
    throw new WalletError(response.message);
  }

  return response.data;
};

const adena = (target: Window = window) => (target as { adena?: Adena }).adena;

/** The ugnot in an account's coins, such as "1000ugnot" or "5foo,1000ugnot". */
export const ugnotOf = (coins: string | undefined) => {
  for (const coin of (coins ?? "").split(",")) {
    const match = /^(\d+)ugnot$/.exec(coin.trim());
    if (match) return BigInt(match[1]!);
  }

  return coins === undefined ? null : 0n;
};

export const gnoChainId = (network: string) => network.slice("gno:".length);

/** The bank send that pays these requirements, as Adena signs it. */
export const paymentTx = (from: string, requirements: PaymentRequirements) => {
  if (requirements.asset !== Denomination) {
    throw new WalletError(`x402 on Gno pays in ${Denomination} only`);
  }

  if (!/^\d+$/.test(requirements.amount) || !requirements.payTo) {
    throw new WalletError("The payment requirements are malformed");
  }

  return {
    messages: [
      {
        type: "/bank.MsgSend",
        value: {
          from_address: from,
          to_address: requirements.payTo,
          amount: `${requirements.amount}${Denomination}`,
        },
      },
    ],
    gasFee: GasFee,
    gasWanted: GasWanted,
    memo: "",
  };
};

export const createGno = (target?: Window): Family => ({
  connect: async (requirements, context) => {
    const wallet = adena(target);
    if (!wallet) {
      throw new WalletError(
        "Install Adena to pay from a Gno.land wallet, then reload",
      );
    }

    const established = await wallet.AddEstablish(
      context.config.appName ?? "Kite",
    );
    if (
      established.status !== "success" &&
      established.type !== "ALREADY_CONNECTED"
    ) {
      return null;
    }

    const chainId = gnoChainId(requirements.network);
    let account = ok(await wallet.GetAccount());
    if (account.chainId !== chainId) {
      const switched = await wallet.SwitchNetwork(chainId);
      if (switched.status !== "success") {
        const rpcUrl = context.config.rpcUrls?.[requirements.network];
        if (!rpcUrl) {
          throw new WalletError(`Switch Adena to ${chainId} and try again`);
        }

        ok(
          await wallet.AddNetwork({
            chainId,
            chainName:
              context.config.networks?.[requirements.network]?.name ?? chainId,
            rpcUrl,
          }),
        );
        ok(await wallet.SwitchNetwork(chainId));
      }

      account = ok(await wallet.GetAccount());
    }

    const address = account.address;

    return {
      name: "Adena",
      address,
      pay: async (accepted) => {
        const signed = ok(await wallet.SignTx(paymentTx(address, accepted)));
        return { transaction: signed.encodedTransaction };
      },
      balance: async () => {
        const current = await wallet.GetAccount();
        return current.status === "success"
          ? ugnotOf(current.data.coins)
          : null;
      },
    };
  },
});

export const gno = createGno();
