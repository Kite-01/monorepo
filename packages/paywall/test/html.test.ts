import { describe, expect, it } from "vitest";
import { defaultScriptUrl, paywall, type PaywallData } from "../src";
import { version } from "../package.json";
import { required } from "./fixtures";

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

    const html = paywall({
      appName: '<img src=x onerror="alert(1)">',
    }).generateHtml(hostile);

    expect(html.match(/<script/g)).toHaveLength(2);
    expect(html).not.toContain("<img");
    expect(dataOf(html).paymentRequired.resource.description).toBe(
      "</script><script>alert(1)</script>",
    );
  });

  it("merges the request's config over the defaults", () => {
    const html = paywall({
      appName: "Blog",
      networks: { "eip155:84532": { name: "Base Sepolia" } },
      rpcUrls: { "stellar:pubnet": "https://rpc.test" },
    }).generateHtml(required(), {
      price: "0.01",
      currency: "USD",
      networks: { "stellar:testnet": { name: "Stellar Testnet" } },
    });

    expect(dataOf(html).config).toEqual({
      appName: "Blog",
      price: "0.01",
      currency: "USD",
      networks: {
        "eip155:84532": { name: "Base Sepolia" },
        "stellar:testnet": { name: "Stellar Testnet" },
      },
      rpcUrls: { "stellar:pubnet": "https://rpc.test" },
    });
  });
});
