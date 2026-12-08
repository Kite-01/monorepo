import { describe, expect, it } from "vitest";
import { paymentComplete } from "../src";

const receipt = {
  title: "A private article",
  amount: "0.001 USDC",
  quote: "$0.001",
  network: {
    name: "Base Sepolia",
    icon: "https://icons.example/base.svg",
  },
  payer: {
    address: "0x1234567890abcdef1234567890abcdef12345678",
    explorerUrl:
      "https://sepolia.basescan.org/address/0x1234567890abcdef1234567890abcdef12345678",
  },
  transaction: {
    hash: `0x${"a".repeat(64)}`,
    explorerUrl: `https://sepolia.basescan.org/tx/0x${"a".repeat(64)}`,
  },
};

describe("payment complete page", () => {
  it("renders a linked receipt with the auto-continue countdown", () => {
    const html = paymentComplete({
      ...receipt,
      returnUrl: "https://shop.example/thanks?status=completed",
    });

    expect(html).toContain("<h1>Payment complete</h1>");
    expect(html).toContain("<strong>0.001 USDC</strong>");
    expect(html).toContain("<span>$0.001</span>");
    expect(html).toContain('<dt>Title</dt><dd class="value">A private article');
    expect(html).toContain('class="network-icon"');
    expect(html).toContain("sepolia.basescan.org/address/");
    expect(html).toContain("sepolia.basescan.org/tx/");
    expect(html).toContain('Continue to app (<span id="countdown">5s</span>)');
    expect(html).toContain("location.replace(destination)");
    expect(html).toContain(
      'href="https://shop.example/thanks?status=completed"',
    );
  });

  it("omits the continue action when there is no return URL", () => {
    const html = paymentComplete(receipt);

    expect(html).toContain("<h1>Payment complete</h1>");
    expect(html).not.toContain("Continue to app");
    expect(html).not.toContain('id="countdown"');
  });

  it("skips fields that aren't available", () => {
    const html = paymentComplete({
      transaction: receipt.transaction,
    });

    expect(html).toContain("<h1>Payment complete</h1>");
    expect(html).toContain("<dt>Transaction</dt>");
    expect(html).not.toContain("Amount paid");
    expect(html).not.toContain("<dt>Title</dt>");
    expect(html).not.toContain("Unavailable");
  });

  it("renders the bare confirmation when nothing else is known", () => {
    const html = paymentComplete({});

    expect(html).toContain("<h1>Payment complete</h1>");
    expect(html).not.toContain("Amount paid");
    expect(html).not.toContain('<dl class="details">');
    expect(html).not.toContain("Continue to app");
  });

  it("preserves whether the return URL has an explicit root slash", () => {
    const bareOrigin = paymentComplete({
      ...receipt,
      returnUrl: "https://shop.example",
    });
    const rootSlash = paymentComplete({
      ...receipt,
      returnUrl: "https://shop.example/",
    });

    expect(bareOrigin).toContain('href="https://shop.example"');
    expect(rootSlash).toContain('href="https://shop.example/"');
  });

  it("escapes text and refuses unsafe action and explorer URLs", () => {
    const html = paymentComplete({
      ...receipt,
      title: "<script>alert(1)</script>",
      returnUrl: "javascript:alert(1)",
      payer: {
        address: receipt.payer.address,
        explorerUrl: "javascript:alert(1)",
      },
    });

    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toContain("Continue to app");
  });
});
