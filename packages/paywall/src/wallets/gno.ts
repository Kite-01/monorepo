import type { PaymentRequirements } from "@x402/core/types";
import { WalletError, type Wallet } from "./wallet";

type AdenaResponse<T = Record<string, unknown>> = {
  status: "success" | "failure";
  type: string;
  message: string;
  data: T;
};

type Message = { type: string; value: Record<string, unknown> };

/** The parts of Adena's injected API (`window.adena`) that paying uses. */
export type Adena = {
  AddEstablish: (name: string) => Promise<AdenaResponse>;
  GetAccount: () => Promise<
    AdenaResponse<{ address: string; chainId: string; coins?: string }>
  >;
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

export const ok = <T>(response: AdenaResponse<T>) => {
  if (response.status !== "success") {
    throw new WalletError(response.message);
  }

  return response.data;
};

/** The ugnot in an account's coins, such as "1000ugnot" or "5foo,1000ugnot". */
export const ugnotOf = (coins: string | undefined) => {
  for (const coin of (coins ?? "").split(",")) {
    const match = /^(\d+)ugnot$/.exec(coin.trim());
    if (match) {
      return BigInt(match[1]!);
    }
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

/** Pays with a connected Adena account: a signed bank send Kite broadcasts. */
export const gnoWallet = (options: {
  adena: Adena;
  address: string;
  icon?: string;
}): Wallet => {
  const { adena, address, icon } = options;

  return {
    name: "Adena",
    icon,
    address,
    pay: async (requirements) => {
      const signed = ok(await adena.SignTx(paymentTx(address, requirements)));
      return { transaction: signed.encodedTransaction };
    },
    balance: async () => {
      const account = await adena.GetAccount();
      return account.status === "success" ? ugnotOf(account.data.coins) : null;
    },
  };
};
