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

    hostile.accepts[0]!.extra = { name: '<img src=x onerror="alert(1)">' };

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

  it("passes the page only the price, currency and networks", () => {
    const html = paywall().generateHtml(required(), {
      price: "0.01",
      currency: "USD",
      networks: { "stellar:testnet": { name: "Stellar Testnet" } },
      // what an @x402/core server may also send: none of it reaches the page
      appName: "Another brand",
      appLogo: "https://another.example/logo.png",
    } as never);

    expect(dataOf(html).config).toEqual({
      price: "0.01",
      currency: "USD",
      networks: { "stellar:testnet": { name: "Stellar Testnet" } },
    });
    expect(html).not.toContain("Another brand");
  });
});
