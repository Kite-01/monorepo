import type { PaymentRequirements } from "@x402/core/types";
import { WalletError, type Wallet } from "./wallet";

/** `@x402/near`'s client signer, such as a wallet signing delegate actions. */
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

/** An account's balance of a NEP-141 token, from a view call; null if unknown. */
export const ftBalance = async (
  network: string,
  token: string,
  account: string,
) => {
  const rpcUrl = RpcUrls[network];
  if (!rpcUrl) return null;

  try {
    const response = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "kite",
        method: "query",
        params: {
          request_type: "call_function",
          finality: "final",
          account_id: token,
          method_name: "ft_balance_of",
          args_base64: btoa(JSON.stringify({ account_id: account })),
        },
      }),
    });
    const { result } = (await response.json()) as {
      result?: { result?: number[] };
    };
    if (!result?.result) return null;

    return BigInt(JSON.parse(String.fromCharCode(...result.result)) as string);
  } catch {
    return null;
  }
};

/**
 * Pays with a NEAR wallet that signs delegate actions (NEP-366): it signs one
 * `ft_transfer`, and Kite relays it and pays the gas.
 */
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
        return { signedDelegateAction };
      } catch (error) {
        throw new WalletError((error as Error).message ?? String(error));
      }
    },
    balance: (requirements) =>
      ftBalance(requirements.network, requirements.asset, address),
  };
};
