import { WalletError, type Family } from "./wallet";
import { nearWallet } from "../wallets/near";
import * as nearWallets from "@fastnear/wallet";

type Wallets = Pick<
  typeof nearWallets,
  "connect" | "signDelegateActions" | "walletName"
>;

const encoded = (result: unknown) => {
  const value =
    typeof result === "string"
      ? result
      : (result as { borshSerializedBase64?: unknown } | undefined)
          ?.borshSerializedBase64;

  if (typeof value !== "string" || !value)
    throw new WalletError("The wallet didn't return a signed delegate action");

  return value;
};

export const createNear = (wallets: Wallets = nearWallets): Family => ({
  connect: async (requirements) => {
    const network =
      requirements.network === "near:mainnet" ? "mainnet" : "testnet";

    let connected;

    try {
      connected = await wallets.connect({
        network,
        features: {
          signDelegateActions: true,
          signDelegateActionsWithTtl: true,
        },
      });
    } catch (error) {
      throw new WalletError((error as Error).message ?? String(error));
    }

    if (!connected) {
      return null;
    }

    const signerId = connected.accountId;

    return nearWallet({
      name: wallets.walletName({ network }) ?? "NEAR wallet",
      address: signerId,
      signer: {
        createSignedDelegateAction: async ({ paymentRequirements }) => {
          const { signedDelegateActions } = await wallets.signDelegateActions({
            network,
            signerId,
            delegateActions: [
              {
                receiverId: paymentRequirements.asset,
                blockHeightTtl: paymentRequirements.maxTimeoutSeconds,
                actions: [
                  {
                    type: "FunctionCall",
                    params: {
                      methodName: "ft_transfer",
                      args: {
                        receiver_id: paymentRequirements.payTo,
                        amount: paymentRequirements.amount,
                      },
                      gas: "30000000000000",
                      deposit: "1",
                    },
                  },
                ],
              },
            ],
          });
          if (signedDelegateActions.length !== 1) {
            throw new WalletError(
              "The wallet didn't return a signed delegate action",
            );
          }

          return encoded(signedDelegateActions[0]);
        },
      },
    });
  },
});

export const near = createNear();
