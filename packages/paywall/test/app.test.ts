// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  decodePaymentSignatureHeader,
  encodePaymentRequiredHeader,
} from "@x402/core/http";
import { mount } from "../src/browser/app";
import type { Family, Wallet } from "../src/browser/wallet";
import { base, gno, near, required, stellar } from "./fixtures";

const wallet: Wallet = {
  name: "Test wallet",
  address: "0x2222222222222222222222222222222222222222",
  pay: vi.fn(async () => ({ signature: "0xsig" })),
};

const connect = vi.fn<Family["connect"]>(async () => wallet);

vi.mock("../src/browser/families", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/browser/families")>()),
  loadFamily: vi.fn(async () => ({ connect })),
}));

const config = {
  appName: "Blog",
  price: "0.01",
  currency: "USD",
  networks: {
    "eip155:84532": {
      name: "Base Sepolia",
      symbol: "USDC",
      decimals: 6,
      testnet: true,
    },
    "stellar:testnet": {
      name: "Stellar Testnet",
      symbol: "USDC",
      decimals: 7,
      testnet: true,
    },
  },
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const settle = async () => {
  for (let i = 0; i < 10; i++) await tick();
};

const buttons = (root: HTMLElement) => [...root.querySelectorAll("button")];
const click = (root: HTMLElement, text: string) => {
  const button = buttons(root).find((b) => b.textContent?.includes(text));
  if (!button) throw new Error(`no button ${text} in ${root.textContent}`);
  button.click();
};

let root: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = "";
  root = document.createElement("div");
  document.body.append(root);
  vi.clearAllMocks();
});

describe("paywall page", () => {
  it("lists the chains a browser wallet can pay on, with their amounts", () => {
    mount({
      root,
      paymentRequired: required(),
      config,
      url: "https://blog.test/article",
    });

    const chains = [...root.querySelectorAll(".option")].map(
      (c) => c.textContent,
    );
    expect(chains).toEqual([
      "Base Sepolia0.01 USDC",
      "Stellar Testnet0.01 USDC",
      "Gno.land test11",
    ]);
    expect(root.querySelector(".testnet")?.textContent).toBe(
      "Testnet: every payment here uses test funds",
    );
    expect(root.querySelector(".merchant")?.textContent).toBe("BBlog");
    expect(root.querySelector(".order")?.textContent).toMatch(
      /^A short article\$0\.01$/,
    );
  });

  it("says so when no chain can be paid from a browser", () => {
    mount({
      root,
      paymentRequired: required([near]),
      config,
      url: "https://blog.test/article",
    });
    expect(root.querySelector(".error")?.textContent).toMatch(
      /can't be paid from a browser wallet/,
    );
  });

  it("connects, pays and shows the paid page", async () => {
    const fetch = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response("<h1>The article</h1>", {
          headers: { "content-type": "text/html" },
        }),
    );
    vi.stubGlobal("fetch", fetch);
    const replaceDocument = vi.fn();

    mount({
      root,
      paymentRequired: required([base, stellar, gno]),
      config,
      url: "https://blog.test/article",
      replaceDocument,
    });
    click(root, "Base Sepolia");
    await settle();

    expect(connect).toHaveBeenCalledWith(
      base,
      expect.objectContaining({ config }),
    );
    expect(root.textContent).toContain("Test wallet · 0x2222…2222");

    click(root, "Pay");
    await settle();

    expect(wallet.pay).toHaveBeenCalledWith(base);
    const init = fetch.mock.calls[0]![1] as RequestInit;
    expect(
      decodePaymentSignatureHeader(
        (init.headers as Record<string, string>)["PAYMENT-SIGNATURE"]!,
      ).accepted,
    ).toEqual(base);
    expect(replaceDocument).toHaveBeenCalledWith("<h1>The article</h1>");
  });

  it("shows other content on the page", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("# The article", {
            headers: { "content-type": "text/markdown" },
          }),
      ),
    );

    mount({
      root,
      paymentRequired: required([base]),
      config,
      url: "https://blog.test/article",
    });
    click(root, "Base Sepolia");
    await settle();
    click(root, "Pay");
    await settle();

    expect(root.querySelector(".status h2")?.textContent).toBe(
      "Payment complete",
    );
    expect(root.querySelector(".status p")?.textContent).toBe(
      "Blog has received your payment.",
    );
    expect(root.querySelector(".content")?.textContent).toBe("# The article");
  });

  it("goes back to the chains with the server's reason when it refuses", async () => {
    const again = {
      ...required([base]),
      error: "This payment has already been used",
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("", {
            status: 402,
            headers: { "PAYMENT-REQUIRED": encodePaymentRequiredHeader(again) },
          }),
      ),
    );

    mount({
      root,
      paymentRequired: required([base, stellar]),
      config,
      url: "https://blog.test/article",
    });
    click(root, "Base Sepolia");
    await settle();
    click(root, "Pay");
    await settle();

    expect(root.querySelector(".error")?.textContent).toBe(
      "This payment has already been used",
    );
    expect(root.querySelectorAll(".option")).toHaveLength(1);
  });

  it("asks which wallet in the sheet when there are several", async () => {
    connect.mockImplementationOnce(async (_accepted, context) => {
      const picked = await context.choose([
        { id: "a", name: "MetaMask" },
        { id: "b", name: "Rabby" },
      ]);
      return picked ? { ...wallet, name: picked.name } : null;
    });

    mount({
      root,
      paymentRequired: required([base]),
      config,
      url: "https://blog.test/article",
    });
    click(root, "Base Sepolia");
    await settle();

    expect(root.querySelector(".sheet-header h2")?.textContent).toBe(
      "Choose a wallet",
    );
    click(root, "Rabby");
    await settle();

    expect(root.textContent).toContain("Rabby · 0x2222…2222");
  });

  it("stays connected when the wallet doesn't sign", async () => {
    vi.mocked(wallet.pay).mockRejectedValueOnce(
      new Error("You declined the payment in your wallet"),
    );

    mount({
      root,
      paymentRequired: required([base]),
      config,
      url: "https://blog.test/article",
    });
    click(root, "Base Sepolia");
    await settle();
    click(root, "Pay");
    await settle();

    expect(root.querySelector(".error")?.textContent).toBe(
      "You declined the payment in your wallet",
    );
    expect(buttons(root).some((b) => b.textContent === "Pay")).toBe(true);
  });
});
