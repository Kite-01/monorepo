// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { recoverTypedDataAddress, getAddress } from "viem";
import { chainIdOf, evm } from "../src/browser/evm";
import { WalletError, type WalletOption } from "../src/browser/wallet";
import { base } from "./fixtures";

const account = privateKeyToAccount(generatePrivateKey());

const fakeWallet = (options: { chainId?: number; reject?: string } = {}) => {
  let chainId = options.chainId ?? 1;
  const calls: string[] = [];

  const provider = {
    request: vi.fn(
      async ({ method, params }: { method: string; params?: unknown[] }) => {
        calls.push(method);
        if (method === options.reject) {
          throw Object.assign(new Error("User rejected"), { code: 4001 });
        }

        switch (method) {
          case "eth_requestAccounts":
          case "eth_accounts":
            return [account.address];
          case "eth_chainId":
            return `0x${chainId.toString(16)}`;
          case "wallet_switchEthereumChain":
            chainId = Number((params![0] as { chainId: string }).chainId);
            return null;
          case "eth_signTypedData_v4": {
            const typed = JSON.parse(params![1] as string);
            delete typed.types.EIP712Domain;
            return account.signTypedData(typed);
          }
          default:
            throw new Error(`unexpected ${method}`);
        }
      },
    ),
  };

  return { provider, calls, chainId: () => chainId };
};

const context = { config: {}, choose: vi.fn() };

afterEach(() => {
  delete (window as { ethereum?: unknown }).ethereum;
});

describe("evm", () => {
  it("reads the chain id from the network", () => {
    expect(chainIdOf("eip155:8453")).toBe(8453);
    expect(() => chainIdOf("eip155:x")).toThrow(WalletError);
  });

  it("switches chain and signs an EIP-3009 authorization for the requirements", async () => {
    const wallet = fakeWallet();
    (window as { ethereum?: unknown }).ethereum = wallet.provider;

    const connected = (await evm.connect(base, context))!;
    expect(connected.address).toBe(account.address);

    const payload = (await connected.pay(base)) as {
      signature: `0x${string}`;
      authorization: Record<string, string>;
    };

    expect(wallet.chainId()).toBe(84532);
    expect(payload.authorization).toMatchObject({
      from: account.address,
      to: getAddress(base.payTo),
      value: base.amount,
    });

    const signer = await recoverTypedDataAddress({
      domain: {
        name: "USDC",
        version: "2",
        chainId: 84532,
        verifyingContract: base.asset as `0x${string}`,
      },
      types: {
        TransferWithAuthorization: [
          { name: "from", type: "address" },
          { name: "to", type: "address" },
          { name: "value", type: "uint256" },
          { name: "validAfter", type: "uint256" },
          { name: "validBefore", type: "uint256" },
          { name: "nonce", type: "bytes32" },
        ],
      },
      primaryType: "TransferWithAuthorization",
      message: {
        ...payload.authorization,
        value: BigInt(payload.authorization.value!),
        validAfter: BigInt(payload.authorization.validAfter!),
        validBefore: BigInt(payload.authorization.validBefore!),
      } as never,
      signature: payload.signature,
    });
    expect(signer).toBe(account.address);
  });

  it("backs out when the payer rejects the connection", async () => {
    (window as { ethereum?: unknown }).ethereum = fakeWallet({
      reject: "eth_requestAccounts",
    }).provider;
    expect(await evm.connect(base, context)).toBeNull();
  });

  it("says so when the payer declines the signature", async () => {
    (window as { ethereum?: unknown }).ethereum = fakeWallet({
      chainId: 84532,
      reject: "eth_signTypedData_v4",
    }).provider;

    const connected = (await evm.connect(base, context))!;
    await expect(connected.pay(base)).rejects.toThrow(
      "You declined the payment in your wallet",
    );
  });

  it("asks which wallet when several announce themselves", async () => {
    const first = fakeWallet();
    const second = fakeWallet();
    const announce = () => {
      for (const [uuid, wallet] of [
        ["a", first],
        ["b", second],
      ] as const) {
        window.dispatchEvent(
          new CustomEvent("eip6963:announceProvider", {
            detail: {
              info: { uuid, name: uuid, icon: "", rdns: uuid },
              provider: wallet.provider,
            },
          }),
        );
      }
    };
    window.addEventListener("eip6963:requestProvider", announce);

    const choose = vi.fn(async (options: WalletOption[]) => options[1]!);
    const connected = await evm.connect(base, { config: {}, choose });

    window.removeEventListener("eip6963:requestProvider", announce);
    expect(choose.mock.calls[0]![0].map((o) => o.name)).toEqual(["a", "b"]);
    expect(connected!.name).toBe("b");
    expect(second.calls).toContain("eth_requestAccounts");
    expect(first.calls).not.toContain("eth_requestAccounts");
  });

  it("explains when there's no wallet", async () => {
    await expect(evm.connect(base, context)).rejects.toThrow(
      /No EVM wallet found/,
    );
  });
});
