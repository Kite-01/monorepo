// @vitest-environment happy-dom
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { getAddress, recoverTypedDataAddress } from "viem";
import { describe, expect, it, vi } from "vitest";
import { chainIdOf, evmWallet } from "../src/wallets/evm";
import { WalletError } from "../src/wallets/wallet";
import { baseSepolia } from "viem/chains";
import { chainFor } from "../src/browser/chains";
import { base } from "./fixtures";

const account = privateKeyToAccount(generatePrivateKey());

const fakeProvider = (options: { chainId?: number; reject?: string } = {}) => {
  let chainId = options.chainId ?? 1;
  const calls: string[] = [];

  const request = vi.fn(
    async ({ method, params }: { method: string; params?: unknown[] }) => {
      calls.push(method);
      if (method === options.reject) {
        throw Object.assign(new Error("User rejected"), { code: 4001 });
      }

      switch (method) {
        case "eth_chainId":
          return `0x${chainId.toString(16)}`;

        case "wallet_switchEthereumChain":
          chainId = Number((params![0] as { chainId: string }).chainId);
          return null;

        case "eth_call":
          return `0x${7_654_321n.toString(16).padStart(64, "0")}`;

        case "eth_signTypedData_v4": {
          const typed = JSON.parse(params![1] as string);
          delete typed.types.EIP712Domain;
          return account.signTypedData(typed);
        }

        default:
          throw new Error(`unexpected ${method}`);
      }
    },
  );

  return {
    provider: { request } as never,
    calls,
    chainId: () => chainId,
  };
};

const connected = (provider: never) => {
  return {
    name: "MetaMask",
    address: account.address,
    provider,
    chains: [baseSepolia],
  };
};

describe("evm", () => {
  it("reads the chain id from the network", () => {
    expect(chainIdOf("eip155:8453")).toBe(8453);
    expect(() => chainIdOf("eip155:x")).toThrow(WalletError);
  });

  it("describes the chain for RainbowKit with Kite's name and viem's public RPC", async () => {
    const known = await chainFor("eip155:84532", "Base Sepolia (Kite)");
    expect(known).toMatchObject({
      id: 84532,
      name: "Base Sepolia (Kite)",
      rpcUrls: {
        default: {
          http: ["https://sepolia.base.org"],
        },
      },
    });

    const unknown = await chainFor("eip155:4242424242");
    expect(unknown).toMatchObject({
      id: 4242424242,
      name: "eip155:4242424242",
      nativeCurrency: {
        symbol: "ETH",
      },
    });

    const qday = await chainFor("eip155:44005", "Qday", [
      "https://rpc-test.qday.info",
    ]);
    expect(qday.rpcUrls.default.http).toEqual(["https://rpc-test.qday.info"]);
  });

  it("switches chain and signs an EIP-3009 authorization for the requirements", async () => {
    const wallet = fakeProvider();
    const payer = evmWallet(connected(wallet.provider));
    const payload = (await payer.pay(base)) as {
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

  it("reads the token balance from the chain's RPC when the wallet is on another chain", async () => {
    const wallet = fakeProvider();
    const rpc = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init!.body));
      expect(body.method).toBe("eth_call");

      return Response.json({
        jsonrpc: "2.0",
        id: body.id,
        result: `0x${1_234_567n.toString(16).padStart(64, "0")}`,
      });
    });

    vi.stubGlobal("fetch", rpc);

    const payer = evmWallet(connected(wallet.provider));

    expect(await payer.balance(base)).toBe(1_234_567n);
    expect(String(rpc.mock.calls[0]![0])).toMatch(
      /^https:\/\/sepolia\.base\.org\/?$/,
    );
    expect(wallet.calls).toEqual(["eth_chainId"]);

    rpc.mockRejectedValue(new Error("offline"));
    expect(await payer.balance(base)).toBeNull();
    vi.unstubAllGlobals();
  });

  it("reads the token balance through the wallet when the public RPCs fail", async () => {
    const wallet = fakeProvider({ chainId: 84532 });
    const rpc = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", rpc);

    const payer = evmWallet(connected(wallet.provider));

    expect(await payer.balance(base)).toBe(7_654_321n);
    expect(rpc).toHaveBeenCalled();
    expect(wallet.calls).toContain("eth_call");
    vi.unstubAllGlobals();
  });

  it("falls back to the next configured RPC when reading a token balance", async () => {
    const urls = ["https://arc-primary.test", "https://arc-fallback.test"];
    const chain = await chainFor("eip155:5042002", "Arc Testnet", urls);
    const wallet = fakeProvider();
    const calls: string[] = [];
    const rpc = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push(String(url));
      if (String(url) === `${urls[0]}/`) {
        return new Response("offline", {
          status: 503,
        });
      }

      const body = JSON.parse(String(init!.body));
      return Response.json({
        jsonrpc: "2.0",
        id: body.id,
        result: `0x${1_234_567n.toString(16).padStart(64, "0")}`,
      });
    });

    vi.stubGlobal("fetch", rpc);

    const payer = evmWallet({
      ...connected(wallet.provider),
      chains: [chain],
    });

    expect(await payer.balance({ ...base, network: "eip155:5042002" })).toBe(
      1_234_567n,
    );
    expect(calls).toContain(`${urls[0]}/`);
    expect(calls).toContain(`${urls[1]}/`);
    vi.unstubAllGlobals();
  });

  it("refuses a chain it wasn't given", async () => {
    const wallet = fakeProvider();
    await expect(
      evmWallet(connected(wallet.provider)).pay({
        ...base,
        network: "eip155:1",
      }),
    ).rejects.toThrow("This wallet can't pay on eip155:1");
    expect(wallet.calls).toEqual([]);
  });

  it("doesn't switch a wallet already on the chain", async () => {
    const wallet = fakeProvider({ chainId: 84532 });
    await evmWallet(connected(wallet.provider)).pay(base);
    expect(wallet.calls).not.toContain("wallet_switchEthereumChain");
  });

  it("says so when the payer declines the signature", async () => {
    const wallet = fakeProvider({
      chainId: 84532,
      reject: "eth_signTypedData_v4",
    });

    await expect(
      evmWallet(connected(wallet.provider)).pay(base),
    ).rejects.toThrow("You declined the payment in your wallet");
  });

  it("says so when the payer won't switch chain", async () => {
    const wallet = fakeProvider({ reject: "wallet_switchEthereumChain" });
    await expect(
      evmWallet(connected(wallet.provider)).pay(base),
    ).rejects.toThrow(/Switch your wallet's network/);
  });
});
