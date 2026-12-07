import { afterEach, describe, expect, it, vi } from "vitest";
import { createNear } from "../src/browser/near";
import { ftBalance } from "../src/wallets/near";
import { near } from "./fixtures";

const fakeWallets = (
  connected: { accountId: string } | null = { accountId: "payer.testnet" },
) => ({
  connect: vi.fn(async () => connected),
  walletName: vi.fn(() => "Meteor Wallet"),
  signDelegateActions: vi.fn(async () => ({
    signedDelegateActions: [{ borshSerializedBase64: "c2lnbmVk" }],
  })),
});

const context = {
  config: {},
  assets: "/",
  site: "blog.test",
};

afterEach(() => vi.unstubAllGlobals());

describe("near", () => {
  it("asks only for wallets that sign delegate actions", async () => {
    const wallets = fakeWallets();
    await createNear(wallets as never).connect(near, context);

    expect(wallets.connect).toHaveBeenCalledWith({
      network: "testnet",
      features: {
        signDelegateActions: true,
        signDelegateActionsWithTtl: true,
      },
    });
  });

  it("signs one ft_transfer of the amount to payTo", async () => {
    const wallets = fakeWallets();
    const wallet = (await createNear(wallets as never).connect(near, context))!;

    expect(wallet.name).toBe("Meteor Wallet");
    expect(wallet.address).toBe("payer.testnet");
    expect(await wallet.pay(near)).toEqual({
      signedDelegateAction: "c2lnbmVk",
    });
    expect(wallets.signDelegateActions).toHaveBeenCalledWith({
      network: "testnet",
      signerId: "payer.testnet",
      delegateActions: [
        {
          receiverId: near.asset,
          blockHeightTtl: 300,
          actions: [
            {
              type: "FunctionCall",
              params: {
                methodName: "ft_transfer",
                args: {
                  receiver_id: near.payTo,
                  amount: near.amount,
                },
                gas: "30000000000000",
                deposit: "1",
              },
            },
          ],
        },
      ],
    });
  });

  it("returns null when the payer backs out", async () => {
    expect(
      await createNear(fakeWallets(null) as never).connect(near, context),
    ).toBeNull();
  });

  it("reads the token balance with ft_balance_of", async () => {
    const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      Response.json({
        result: {
          result: [...new TextEncoder().encode('"42000"')],
        },
      }),
    );

    vi.stubGlobal("fetch", fetch);

    expect(await ftBalance("near:testnet", near.asset, "payer.testnet")).toBe(
      42000n,
    );
    const body = JSON.parse(fetch.mock.calls[0]![1]!.body as string);
    expect(body.params).toMatchObject({
      account_id: near.asset,
      method_name: "ft_balance_of",
      args_base64: btoa('{"account_id":"payer.testnet"}'),
    });
  });
});
