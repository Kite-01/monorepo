import { type PaymentRequirements } from "@x402/core/types";
import { WalletError, type Wallet } from "./wallet";

export type NearSigner = {
  createSignedDelegateAction: (input: {
    x402Version: number;
    paymentRequirements: PaymentRequirements;
  }) => Promise<string>;
};

const RpcUrls: Record<string, string> = {
  "near:mainnet": "https://free.rpc.fastnear.com",
  "near:testnet": "https://test.rpc.fastnear.com",
};

export const ftBalance = async (
  network: string,
  token: string,
  account: string,
) => {
  const rpcUrl = RpcUrls[network];
  if (!rpcUrl) {
    return null;
  }

  try {
    const response = await fetch(rpcUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "kite",
        method: "query",
        params: {
          request_type: "call_function",
          finality: "final",
          account_id: token,
          method_name: "ft_balance_of",
          args_base64: btoa(
            JSON.stringify({
              account_id: account,
            }),
          ),
        },
      }),
    });

    const { result } = (await response.json()) as {
      result?: {
        result?: number[];
      };
    };

    if (!result?.result) {
      return null;
    }

    return BigInt(JSON.parse(String.fromCharCode(...result.result)) as string);
  } catch {
    return null;
  }
};

export const nearWallet = (options: {
  name: string;
  icon?: string;
  address: string;
  signer: NearSigner;
}): Wallet => {
  const { name, icon, address, signer } = options;

  return {
    name,
    icon,
    address,
    pay: async (requirements) => {
      try {
        const signedDelegateAction = await signer.createSignedDelegateAction({
          x402Version: 2,
          paymentRequirements: requirements,
        });

        return {
          signedDelegateAction,
        };
      } catch (error) {
        throw new WalletError((error as Error).message ?? String(error));
      }
    },
    balance: (requirements) => {
      return ftBalance(requirements.network, requirements.asset, address);
    },
  };
};
