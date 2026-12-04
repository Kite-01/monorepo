import * as nearWallets from "@fastnear/wallet";
import { nearWallet } from "../wallets/near";
import { WalletError, type Family } from "./wallet";

type Wallets = Pick<
  typeof nearWallets,
  "connect" | "signDelegateActions" | "walletName"
>;

// what @x402/near's clients attach to an ft_transfer
const Gas = "30000000000000";
const OneYocto = "1";

// Wallets that honour blockHeightTtl return the signed delegate as base64 Borsh.
const encoded = (result: unknown) => {
  const value =
    typeof result === "string"
      ? result
      : (result as { borshSerializedBase64?: unknown } | undefined)
          ?.borshSerializedBase64;
  if (typeof value !== "string" || !value) {
    throw new WalletError("The wallet didn't return a signed delegate action");
  }

  return value;
};

// near-connect's picker lists only the wallets that sign delegate actions, such as Meteor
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

    if (!connected) return null;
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
                // about a block a second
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
                      gas: Gas,
                      deposit: OneYocto,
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
