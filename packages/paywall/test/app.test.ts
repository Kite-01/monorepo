// @vitest-environment happy-dom
import {
  decodePaymentSignatureHeader,
  encodePaymentRequiredHeader,
  encodePaymentResponseHeader,
  encodePaymentSignatureHeader,
} from "@x402/core/http";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { base, gno, near, required, stellar } from "./fixtures";
import { type Family, type Wallet } from "../src/browser/wallet";
import { mount } from "../src/browser/app";

const wallet: Wallet = {
  name: "Test wallet",
  address: "0x2222222222222222222222222222222222222222",
  pay: vi.fn(async () => ({ signature: "0xsig" })),
  balance: vi.fn(async () => 500000n), // 0.5 USDC
};

const connect = vi.fn<Family["connect"]>(async () => wallet);

vi.mock("../src/browser/families", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/browser/families")>()),
  loadFamily: vi.fn(async () => ({ connect })),
}));

const config = {
  price: "0.01",
  currency: "USD",
  networks: {
    "eip155:84532": {
      name: "Base Sepolia",
      symbol: "USDC",
      decimals: 6,
    },
    "stellar:testnet": {
      name: "Stellar Testnet",
      symbol: "USDC",
      decimals: 7,
    },
  },
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const settle = async () => {
  for (let i = 0; i < 10; i++) {
    await tick();
  }
};

const flushMicrotasks = async () => {
  for (let i = 0; i < 30; i++) {
    await Promise.resolve();
  }
};

const pendingResponse = () =>
  new Response("{}", {
    status: 402,
    headers: {
      "PAYMENT-RESPONSE": encodePaymentResponseHeader({
        success: false,
        errorReason: "settlement_pending",
        transaction: "",
        network: base.network,
      }),
    },
  });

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
  globalThis.sessionStorage?.clear();
  vi.clearAllMocks();
});

describe("paywall page", () => {
  it("says payment is required and what for, then lists the chains", () => {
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
      "Base Sepolia",
      "Gno.land test11",
      "NEAR Testnet",
      "Stellar Testnet",
    ]);

    expect(root.querySelector(".title")?.textContent).toBe("Payment Required");
    expect(root.querySelector(".price")).toBeNull();
    expect(root.querySelector(".description")?.textContent).toBe(
      "A short article. To access this content, please pay $0.01.",
    );
    expect(root.querySelector(".merchant")).toBeNull();
    expect(root.querySelector(".testnet")).toBeNull();
    expect(root.querySelector(".question")?.textContent).toBe(
      "How would you like to pay?",
    );
    expect(root.querySelector(".sheet + .powered")?.textContent).toBe(
      "Powered byKite",
    );
  });

  it("narrows the chains to the search, keeping the search box", () => {
    mount({
      root,
      paymentRequired: required(),
      config,
      url: "https://blog.test/article",
    });

    const search = root.querySelector<HTMLInputElement>(".search-input")!;
    const names = () =>
      [...root.querySelectorAll(".option")].map((c) => c.textContent);

    search.value = "stel";
    search.dispatchEvent(new Event("input"));
    expect(names()).toEqual(["Stellar Testnet"]);
    expect(root.querySelector(".search-input")).toBe(search);

    search.value = "eip155";
    search.dispatchEvent(new Event("input"));
    expect(names()).toEqual(["Base Sepolia"]);

    search.value = "solana";
    search.dispatchEvent(new Event("input"));
    expect(names()).toEqual([]);
    const empty = root.querySelector<HTMLElement>(".empty")!;
    expect(empty.hidden).toBe(false);
    expect(empty.querySelector(".empty-title")?.textContent).toBe(
      "No chain called “solana”",
    );
    expect(
      [...empty.querySelectorAll(".suggestion")].map((b) => b.textContent),
    ).toEqual(["Base Sepolia", "Gno.land test11", "NEAR Testnet"]);

    empty.querySelector<HTMLButtonElement>(".link")!.click();
    expect(search.value).toBe("");
    expect(names()).toHaveLength(4);
  });

  it("filters by one or more network families from the dropdown", () => {
    const sepolia = { ...base, network: "eip155:11155111" as const };
    mount({
      root,
      paymentRequired: required([base, sepolia, stellar, gno]),
      config: {
        ...config,
        networks: {
          ...config.networks,
          "eip155:11155111": {
            name: "Sepolia",
          },
        },
      },
      url: "https://blog.test/article",
    });

    const names = () =>
      [...root.querySelectorAll(".group .option")].map((c) => c.textContent);
    const button = () =>
      root.querySelector<HTMLButtonElement>(".filter-button")!;
    const menu = () => root.querySelector<HTMLElement>(".menu")!;
    const item = (label: string) =>
      [...menu().querySelectorAll<HTMLLabelElement>(".menu-item")].find(
        (i) => i.querySelector(".menu-label")!.textContent === label,
      )!;
    const tick = (label: string) => {
      const input = item(label).querySelector("input")!;
      input.checked = !input.checked;
      input.dispatchEvent(new Event("change"));
    };
    const checked = () =>
      [...menu().querySelectorAll<HTMLLabelElement>(".menu-item")]
        .filter((i) => i.querySelector("input")!.checked)
        .map((i) => i.querySelector(".menu-label")!.textContent);

    expect(menu().hidden).toBe(true);
    button().click();
    expect(menu().hidden).toBe(false);
    expect(
      [...menu().querySelectorAll(".menu-item")].map((i) => i.textContent),
    ).toEqual(["All networks", "EVM", "Gno.land", "Stellar"]);
    expect(checked()).toEqual(["All networks"]);

    tick("EVM");
    expect(names()).toEqual(["Base Sepolia", "Sepolia"]);
    expect(checked()).toEqual(["EVM"]);
    expect(button().querySelector(".count")?.textContent).toBe("1");

    tick("Gno.land");
    expect(names()).toEqual(["Base Sepolia", "Gno.land test11", "Sepolia"]);
    expect(button().querySelector(".count")?.textContent).toBe("2");

    // with the search, and nothing left: say so and offer what's in the filter
    const search = root.querySelector<HTMLInputElement>(".search-input")!;
    search.value = "stellar";
    search.dispatchEvent(new Event("input"));
    expect(root.querySelector(".empty-title")?.textContent).toBe(
      "No EVM or Gno.land chain called “stellar”",
    );
    expect(
      [...root.querySelectorAll(".suggestion")].map((b) => b.textContent),
    ).toEqual(["Base Sepolia", "Gno.land test11", "Sepolia"]);

    tick("All networks");
    expect(names()).toEqual(["Stellar Testnet"]);
    expect(button().querySelector(".count")).toBeNull();

    // every family ticked is all of them
    search.value = "";
    search.dispatchEvent(new Event("input"));
    tick("EVM");
    tick("Stellar");
    tick("Gno.land");
    expect(checked()).toEqual(["All networks"]);

    // a click elsewhere closes it
    document.body.click();
    expect(menu().hidden).toBe(true);
  });

  it("has no filter when every chain is of one kind", () => {
    mount({
      root,
      paymentRequired: required([base]),
      config,
      url: "https://blog.test/article",
    });
    expect(root.querySelector(".filter-button")).toBeNull();
  });

  it("shows the wallet's balance on review, and stops a payment it can't cover", async () => {
    mount({
      root,
      paymentRequired: required([base]),
      config,
      url: "https://blog.test/article",
    });
    click(root, "Base Sepolia");
    await settle();

    const rows = () =>
      [...root.querySelectorAll(".row")].map((r) => r.textContent);
    expect(rows()).toEqual([
      "WalletTest wallet · 0x2222…2222",
      "NetworkBase Sepolia",
      "Balance0.5 USDC",
    ]);
    expect(root.querySelector(".due")?.textContent).toBe("Pay0.01 USDC≈$0.01");

    vi.mocked(wallet.balance).mockResolvedValueOnce(5000n);
    root.querySelector<HTMLButtonElement>(".back")!.click();
    click(root, "Base Sepolia");
    await settle();

    expect(rows()[2]).toBe("Balance0.005 USDC");
    expect(root.querySelector(".error")?.textContent).toMatch(
      /^Not enough to pay: this wallet holds 0\.005 USDC/,
    );
    expect(buttons(root).find((b) => b.textContent === "Pay")!.disabled).toBe(
      true,
    );
  });

  it("formats the balance, and holds Pay until it's known", async () => {
    let resolve!: (balance: bigint) => void;
    vi.mocked(wallet.balance).mockReturnValueOnce(
      new Promise((r) => (resolve = r)),
    );

    mount({
      root,
      paymentRequired: required([stellar]),
      config,
      url: "https://blog.test/article",
    });
    click(root, "Stellar Testnet");
    await settle();

    const pay = () => buttons(root).find((b) => b.textContent === "Pay")!;
    expect(pay().disabled).toBe(true);

    resolve(25290065007n);
    await settle();

    expect(root.querySelectorAll(".row")[2]!.textContent).toBe(
      "Balance2,529.0065 USDC",
    );
    expect(pay().disabled).toBe(false);
  });

  it("labels an unreadable balance as unavailable", async () => {
    vi.mocked(wallet.balance).mockResolvedValueOnce(null);
    mount({
      root,
      paymentRequired: required([base]),
      config,
      url: "https://blog.test/article",
    });
    click(root, "Base Sepolia");
    await settle();

    expect(root.querySelectorAll(".row")[2]!.textContent).toBe("BalanceN/A");
  });

  it("shows the wallet's icon, and keeps Back while paying, disabled", async () => {
    connect.mockResolvedValueOnce({
      ...wallet,
      icon: "https://icons.test/w.svg",
    });
    let sign!: () => void;
    vi.mocked(wallet.pay).mockReturnValueOnce(
      new Promise((r) => (sign = () => r({ signature: "0xsig" }))),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("<p>paid</p>", {
            headers: { "content-type": "text/html" },
          }),
      ),
    );

    mount({
      root,
      paymentRequired: required([base]),
      config,
      url: "https://blog.test/article",
      replaceDocument: vi.fn(),
    });
    click(root, "Base Sepolia");
    await settle();

    expect(
      root
        .querySelector<HTMLImageElement>(".row .wallet-icon")!
        .getAttribute("src"),
    ).toBe("https://icons.test/w.svg");

    click(root, "Pay");
    await settle();
    expect(root.querySelector<HTMLButtonElement>(".back")!.disabled).toBe(true);
    sign();
    await settle();
  });

  it("says so when no chain can be paid from a browser", () => {
    mount({
      root,
      paymentRequired: required([{ ...near, network: "solana:mainnet" }]),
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

  it("opens a JSON response as a blob", async () => {
    const json = '{"article":"The <page> pays for itself","price":0.01}';
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(json, {
            headers: { "content-type": "application/json; charset=utf-8" },
          }),
      ),
    );
    const blobs: Blob[] = [];
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((blob) => {
        blobs.push(blob as Blob);
        return "blob:https://blog.test/paid";
      });
    const replaceDocument = vi.fn();
    const open = vi.fn();

    mount({
      root,
      paymentRequired: required([base]),
      config,
      url: "https://blog.test/article",
      replaceDocument,
      open,
    });
    click(root, "Base Sepolia");
    await settle();
    click(root, "Pay");
    await settle();

    expect(replaceDocument).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith("blob:https://blog.test/paid");
    expect(blobs[0]!.type).toBe("application/json; charset=utf-8");
    expect(await blobs[0]!.text()).toBe(json);
    createObjectURL.mockRestore();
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

  it("stays on the settling step while the payment confirms", async () => {
    vi.useFakeTimers();
    try {
      const fetch = vi.fn(async () => pendingResponse());
      vi.stubGlobal("fetch", fetch);
      const url = "https://blog.test/article";

      mount({
        root,
        paymentRequired: required([base]),
        config,
        url,
      });

      click(root, "Base Sepolia");
      await flushMicrotasks();

      click(root, "Pay");
      await flushMicrotasks();

      // the first send, then the first confirmation poll
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(root.textContent).toContain("Settling..");
      expect(root.querySelector(".toast")?.textContent).toBe(
        "Settling...hang tight!",
      );
      expect(root.textContent).not.toContain("3/3");
      expect(root.querySelector(".option")).toBeNull();
      // the review fields stay put while it settles
      expect(root.textContent).toContain("Test wallet");
      expect(root.textContent).toContain("0.5 USDC");

      await vi.advanceTimersByTimeAsync(15_000);
      expect(fetch).toHaveBeenCalledTimes(5);

      const stored = globalThis.sessionStorage.getItem(
        `kite-paywall-pending:${url}`,
      );

      expect(stored).toBeTruthy();
      const pending = JSON.parse(stored!) as {
        signature: string;
        wallet?: { name: string };
      };
      expect(decodePaymentSignatureHeader(pending.signature).accepted).toEqual(
        base,
      );
      expect(pending.wallet?.name).toBe("Test wallet");

      await vi.advanceTimersByTimeAsync(10 * 60_000);

      expect(root.textContent).toContain("Still settling");
      expect(root.textContent).toContain("Test wallet");
    } finally {
      vi.useRealTimers();
    }
  });

  it("resumes a settling payment after a reload without signing again", async () => {
    vi.useFakeTimers();
    try {
      const fetch = vi
        .fn()
        .mockResolvedValueOnce(pendingResponse())
        .mockResolvedValueOnce(
          new Response("<h1>The article</h1>", {
            headers: {
              "content-type": "text/html",
            },
          }),
        );

      vi.stubGlobal("fetch", fetch);
      const replaceDocument = vi.fn();
      const url = "https://blog.test/article";
      const signature = encodePaymentSignatureHeader({
        x402Version: 2,
        resource: required([base]).resource,
        accepted: base,
        payload: {
          signature: "0xsig",
        },
      });

      globalThis.sessionStorage.setItem(
        `kite-paywall-pending:${url}`,
        JSON.stringify({
          signature,
          wallet: {
            name: "Test wallet",
            address: "0x2222222222222222222222222222222222222222",
          },
        }),
      );

      mount({
        root,
        paymentRequired: required([base]),
        config,
        url,
        replaceDocument,
      });

      await flushMicrotasks();

      expect(fetch).toHaveBeenCalledTimes(1);
      expect(wallet.pay).not.toHaveBeenCalled();
      expect(connect).not.toHaveBeenCalled();
      expect(root.textContent).toContain("Settling..");
      // the wallet saved with the signature survives the reload; its
      // balance can't be re-read, so that row is omitted rather than stale
      expect(root.textContent).toContain("Test wallet");
      expect(root.textContent).not.toContain("N/A");

      await vi.advanceTimersByTimeAsync(5_000);
      await flushMicrotasks();

      expect(replaceDocument).toHaveBeenCalledWith("<h1>The article</h1>");
      expect(
        globalThis.sessionStorage.getItem(`kite-paywall-pending:${url}`),
      ).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("chain icons", () => {
  it("fall back to a wallet tile when they don't load", () => {
    mount({
      root,
      paymentRequired: required([base]),
      config: {
        ...config,
        networks: {
          "eip155:84532": {
            name: "Base Sepolia",
            icon: "https://icons.test/missing.png",
          },
        },
      },
      url: "https://blog.test/article",
    });

    const img = root.querySelector<HTMLImageElement>(".option img")!;
    img.dispatchEvent(new Event("error"));

    expect(root.querySelector(".option img")).toBeNull();
    expect(root.querySelector(".option .tile")).not.toBeNull();
  });
});
