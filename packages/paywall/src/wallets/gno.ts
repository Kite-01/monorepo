import { type PaymentRequirements } from "@x402/core/types";
import { WalletError, type Wallet } from "./wallet";

type AdenaResponse<T = Record<string, unknown>> = {
  status: "success" | "failure";
  type: string;
  message: string;
  data: T;
};

type Message = {
  type: string;
  value: Record<string, unknown>;
};

export type Adena = {
  AddEstablish: (name: string) => Promise<AdenaResponse>;
  GetAccount: () => Promise<
    AdenaResponse<{
      address: string;
      chainId: string;
      coins?: string;
    }>
  >;
  SwitchNetwork: (chainId: string) => Promise<AdenaResponse>;
  SignTx: (tx: {
    messages: Message[];
    gasFee: number;
    gasWanted: number;
    memo?: string;
  }) => Promise<
    AdenaResponse<{
      encodedTransaction: string;
    }>
  >;
};

const Denomination = "ugnot";

export const ok = <T>(response: AdenaResponse<T>) => {
  if (response.status !== "success") {
    throw new WalletError(response.message);
  }

  return response.data;
};

export const ugnotOf = (coins: string | undefined) => {
  for (const coin of (coins ?? "").split(",")) {
    const match = /^(\d+)ugnot$/.exec(coin.trim());
    if (match) {
      return BigInt(match[1]!);
    }
  }

  return coins === undefined ? null : 0n;
};

export const gnoChainId = (network: string) => {
  return network.slice("gno:".length);
};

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
    gasFee: 100_000,
    gasWanted: 10_000_000,
    memo: "",
  };
};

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
      return {
        transaction: signed.encodedTransaction,
      };
    },
    balance: async () => {
      const account = await adena.GetAccount();
      return account.status === "success" ? ugnotOf(account.data.coins) : null;
    },
  };
};
