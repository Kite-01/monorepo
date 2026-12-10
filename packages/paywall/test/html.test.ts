import {
  createPaywall,
  defaultScriptUrl,
  kiteEvm,
  kiteStellar,
  paywall,
  type PaywallData,
} from "../src";
import { describe, expect, it } from "vitest";
import { required } from "./fixtures";
import { version } from "../package.json";

const dataOf = (html: string) => {
  const json =
    /<script type="application\/json" id="kite-paywall">(.*?)<\/script>/s.exec(
      html,
    )![1]!;

  return JSON.parse(json) as PaywallData;
};

describe("paywall", () => {
  it("embeds the 402 and loads this version's script", () => {
    const html = paywall().generateHtml(required());

    expect(defaultScriptUrl).toBe(
      `https://cdn.jsdelivr.net/npm/@kite-01/paywall@${version}/dist/browser/paywall.js`,
    );
    expect(html).toContain(
      `<script type="module" src="${defaultScriptUrl}"></script>`,
    );
    expect(dataOf(html).paymentRequired).toEqual(required());
  });

  it("serves its script from scriptUrl", () => {
    const html = paywall({ scriptUrl: "/paywall/paywall.js" }).generateHtml(
      required(),
    );
    expect(html).toContain('src="/paywall/paywall.js"');
  });

  it("keeps markup in the data out of the page", () => {
    const hostile = required();
    hostile.resource.description = "</script><script>alert(1)</script>";

    hostile.accepts[0] = {
      ...hostile.accepts[0]!,
      extra: { name: '<img src=x onerror="alert(1)">' },
    };

    const html = paywall().generateHtml(hostile);

    expect(html.match(/<script/g)).toHaveLength(2);
    expect(html).not.toContain("<img");
    expect(dataOf(html).paymentRequired.resource.description).toBe(
      "</script><script>alert(1)</script>",
    );
  });

  it("escapes line and paragraph separators, and nothing else", () => {
    const odd = required();
    odd.resource.description = "one\u2028two\u2029three";

    const html = paywall().generateHtml(odd);

    expect(html).toContain("one\\u2028two\\u2029three");
    expect(dataOf(html).paymentRequired).toEqual(odd);
  });

  it("passes the page the price, the networks and the wallets' app name, and no logo", () => {
    const html = paywall().generateHtml(required(), {
      price: "0.01",
      currency: "USD",
      networks: {
        "stellar:testnet": {
          name: "Stellar Testnet",
        },
      },
      appName: "Blog",
      appLogo: "https://another.example/logo.png",
      testnet: true,
    });

    expect(dataOf(html).config).toEqual({
      price: "0.01",
      currency: "USD",
      networks: {
        "stellar:testnet": {
          name: "Stellar Testnet",
        },
      },
      appName: "Blog",
    });
    expect(html).not.toContain("logo.png");
  });

  it("reads the price and each network's display from extra.kite", () => {
    const offers = required();
    offers.accepts[0] = {
      ...offers.accepts[0]!,
      extra: {
        ...offers.accepts[0]!.extra,
        kite: {
          price: "0.05",
          currency: "USD",
          network: {
            name: "Base Sepolia",
            icon: "https://icons.test/base.png",
          },
        },
      },
    };

    const html = paywall().generateHtml(offers, {
      networks: { [offers.accepts[1]!.network]: { name: "Stellar" } },
    });

    expect(dataOf(html).config).toEqual({
      price: "0.05",
      currency: "USD",
      networks: {
        [offers.accepts[0]!.network]: {
          name: "Base Sepolia",
          icon: "https://icons.test/base.png",
        },
        [offers.accepts[1]!.network]: { name: "Stellar" },
      },
    });
  });

  it("builds like @x402/paywall", () => {
    const provider = createPaywall({ scriptUrl: "/paywall.js" })
      .withNetwork(kiteEvm)
      .withNetwork(kiteStellar)
      .withConfig({ appName: "Blog", price: "1", currency: "GBP" })
      .build();

    const html = provider.generateHtml(required(), { price: "2" });

    expect(html).toContain('src="/paywall.js"');
    expect(dataOf(html).config).toEqual({
      price: "2",
      currency: "GBP",
      appName: "Blog",
      families: ["eip155", "stellar"],
    });
  });
});
