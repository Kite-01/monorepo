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
    expect(root.querySelector(".question")?.textContent).toBe(
      "How would you like to pay?",
    );
    expect(root.querySelector(".lead")?.textContent).toMatch(
      /^A short article · \$0\.01$/,
    );
    expect(root.querySelector(".sheet + .powered")?.textContent).toBe(
      "Powered byKite",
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

  it("replaces the page with any other resource too", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("# The <article>", {
            headers: { "content-type": "text/markdown" },
          }),
      ),
    );
    const replaceDocument = vi.fn();

    mount({
      root,
      paymentRequired: required([base]),
      config,
      url: "https://blog.test/article",
      replaceDocument,
    });
    click(root, "Base Sepolia");
    await settle();
    click(root, "Pay");
    await settle();

    expect(replaceDocument).toHaveBeenCalledOnce();
    expect(replaceDocument.mock.calls[0]![0]).toContain("<pre");
    expect(replaceDocument.mock.calls[0]![0]).toContain(
      "# The &lt;article&gt;</pre>",
    );
  });

  it("opens a resource it can't show as HTML", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(new Uint8Array([37, 80, 68, 70]), {
            headers: { "content-type": "application/pdf" },
          }),
      ),
    );
    const open = vi.fn();

    mount({
      root,
      paymentRequired: required([base]),
      config,
      url: "https://blog.test/article",
      open,
    });
    click(root, "Base Sepolia");
    await settle();
    click(root, "Pay");
    await settle();

    expect(open.mock.calls[0]![0]).toMatch(/^blob:/);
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
