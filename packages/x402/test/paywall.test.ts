import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  decodePaymentRequiredHeader,
  decodePaymentResponseHeader,
} from "@x402/core/http";
import { paywall } from "@kite-01/paywall";
import { x402 } from "../src";
import { offersOf, options, paymentFor, stubKite, type StubKite } from "./stub";

let kite: StubKite;

vi.mock("@kite-01/sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@kite-01/sdk")>()),
  Kite: vi.fn(function () {
    return kite;
  }),
}));

const url = "https://blog.test/post";

const browser = {
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "user-agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
};

const page = () => ({ generateHtml: vi.fn(() => "<!doctype html><p>pay</p>") });

beforeEach(() => {
  kite = stubKite();
});

describe("paywall", () => {
  it("answers a browser with the paywall, and the same offers in PAYMENT-REQUIRED", async () => {
    const shown = page();
    const { response } = await x402({ ...options, paywall: shown })(
      new Request(url, { headers: browser }),
    );

    expect(response!.status).toBe(402);
    expect(response!.headers.get("content-type")).toBe(
      "text/html; charset=utf-8",
    );
    expect(response!.headers.get("cache-control")).toBe("no-store");
    expect(await response!.text()).toBe("<!doctype html><p>pay</p>");

    const required = offersOf(response!);
    expect(required.accepts).toHaveLength(3);
    expect(shown.generateHtml).toHaveBeenCalledWith(required, {
      price: "0.05",
      currency: "USD",
      networks: {
        "stellar:testnet": {
          name: "Stellar Testnet",
          icon: "https://icons.test/stellar.png",
          symbol: "USDC",
          decimals: 7,
        },
        "eip155:84532": {
          name: "Base Sepolia",
          icon: "https://icons.test/base.png",
          symbol: "USDC",
          decimals: 6,
        },
        "gno:test": {
          name: "Gno.land",
          icon: "https://icons.test/gno.png",
          symbol: "GNOT",
          decimals: 6,
        },
      },
    });
  });

  it("answers x402 clients with JSON", async () => {
    const shown = page();
    const handle = x402({ ...options, paywall: shown });

    for (const headers of [
      {} as Record<string, string>,
      { accept: "application/json" },
      { accept: "text/html" }, // no browser user agent
    ]) {
      const { response } = await handle(new Request(url, { headers }));
      expect(response!.headers.get("content-type")).toBe("application/json");
    }

    expect(shown.generateHtml).not.toHaveBeenCalled();
  });

  it("answers a browser with JSON without a paywall", async () => {
    const { response } = await x402(options)(
      new Request(url, { headers: browser }),
    );
    expect(response!.headers.get("content-type")).toBe("application/json");
  });

  it("puts the reason a browser's payment was refused in PAYMENT-REQUIRED", async () => {
    const handle = x402({ ...options, paywall: page() });
    const offered = (await handle(new Request(url, { headers: browser })))
      .response!;
    const payment = paymentFor(offered);

    await handle(
      new Request(url, { headers: { "PAYMENT-SIGNATURE": payment } }),
    );
    const { response } = await handle(
      new Request(url, {
        headers: { ...browser, "PAYMENT-SIGNATURE": payment },
      }),
    );

    expect(response!.status).toBe(402);
    expect(response!.headers.get("content-type")).toContain("text/html");
    expect(
      decodePaymentRequiredHeader(response!.headers.get("PAYMENT-REQUIRED")!)
        .error,
    ).toBe("This payment has already been used");
  });

  it("keeps a settling payment's 402 for the page to retry", async () => {
    const pending = {
      data: {
        success: false,
        errorReason: "settlement_pending",
        transaction: "",
        network: "stellar:testnet",
      },
    };
    kite.x402.settle
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce(pending);

    const handle = x402({ ...options, paywall: page() });
    const offered = (await handle(new Request(url, { headers: browser })))
      .response!;
    const { response } = await handle(
      new Request(url, {
        headers: { ...browser, "PAYMENT-SIGNATURE": paymentFor(offered) },
      }),
    );

    expect(response!.status).toBe(402);
    expect(response!.headers.has("PAYMENT-REQUIRED")).toBe(false);
    expect(
      decodePaymentResponseHeader(response!.headers.get("PAYMENT-RESPONSE")!)
        .errorReason,
    ).toBe("settlement_pending");
  });

  it("describes what it sells in resource.description", async () => {
    const handle = x402({ ...options, description: "Today's article" });
    const { response } = await handle(new Request(url));

    expect(offersOf(response!).resource).toEqual({
      url,
      description: "Today's article",
    });
  });

  it("sends extensions with the 402", async () => {
    const extensions = { bazaar: { info: { output: { type: "text" } } } };
    const { response } = await x402({ ...options, extensions })(
      new Request(url),
    );

    expect(offersOf(response!).extensions).toMatchObject({
      ...extensions,
      "payment-identifier": {
        info: { required: false },
      },
    });
  });

  it("sends resource metadata and catalog details when settling", async () => {
    const handle = x402({
      ...options,
      description: "Weather",
      serviceName: "Weather Now",
      tags: ["weather"],
      iconUrl: "https://blog.test/icon.png",
      extensions: { bazaar: { info: { input: { type: "http" } } } },
    });
    const offered = (await handle(new Request(url))).response!;
    const signature = paymentFor(
      offered,
      "stellar:testnet",
      "pay_1234567890123456",
    );

    await handle(
      new Request(url, { headers: { "PAYMENT-SIGNATURE": signature } }),
    );

    expect(kite.x402.settle.mock.calls[0]![0].body.resource).toMatchObject({
      url,
      description: "Weather",
      serviceName: "Weather Now",
      tags: ["weather"],
      iconUrl: "https://blog.test/icon.png",
      accepts: offersOf(offered).accepts,
      extensions: offersOf(offered).extensions,
    });
  });

  it("takes @kite-01/paywall", async () => {
    const { response } = await x402({
      ...options,
      paywall: paywall({ scriptUrl: "/paywall.js" }),
    })(new Request(url, { headers: browser }));

    const html = await response!.text();
    expect(html).toContain('<script type="module" src="/paywall.js"></script>');
    expect(html).toContain('"price":"0.05"');
    expect(html).toContain('"name":"Base Sepolia"');
  });
});
