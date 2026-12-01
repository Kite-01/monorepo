import { describe, expect, it, vi } from "vitest";
import {
  decodePaymentSignatureHeader,
  encodePaymentRequiredHeader,
  encodePaymentResponseHeader,
} from "@x402/core/http";
import { submit } from "../src/browser/submit";
import { base, required } from "./fixtures";

const settled = encodePaymentResponseHeader({
  success: true,
  transaction: "0xabc",
  network: base.network,
  payer: "0xpayer",
});

const options = (fetch: typeof globalThis.fetch) => ({
  url: "https://blog.test/article",
  required: required([base]),
  accepted: base,
  payload: { signature: "0xsig" },
  fetch,
  wait: async () => {},
});

describe("submit", () => {
  it("sends the payment and returns the paid response", async () => {
    const fetch = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response("paid", { headers: { "PAYMENT-RESPONSE": settled } }),
    );

    const result = await submit(options(fetch));

    expect(result.kind).toBe("paid");
    expect(result.kind === "paid" && result.settlement?.transaction).toBe(
      "0xabc",
    );
    const init = fetch.mock.calls[0]![1] as RequestInit;
    const payment = decodePaymentSignatureHeader(
      (init.headers as Record<string, string>)["PAYMENT-SIGNATURE"]!,
    );
    expect((init.headers as Record<string, string>).Accept).toMatch(
      /^text\/html,/,
    );
    expect(payment).toEqual({
      x402Version: 2,
      resource: required().resource,
      accepted: base,
      payload: { signature: "0xsig" },
    });
  });

  it("sends the same payment again while it settles", async () => {
    const pending = encodePaymentResponseHeader({
      success: false,
      errorReason: "settlement_pending",
      transaction: "",
      network: base.network,
    });
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("{}", {
          status: 402,
          headers: { "PAYMENT-RESPONSE": pending },
        }),
      )
      .mockResolvedValueOnce(
        new Response("paid", { headers: { "PAYMENT-RESPONSE": settled } }),
      );

    const result = await submit(options(fetch));

    expect(result.kind).toBe("paid");
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0]![1]).toEqual(fetch.mock.calls[1]![1]);
  });

  it("gives up waiting after its attempts", async () => {
    const pending = encodePaymentResponseHeader({
      success: false,
      errorReason: "settlement_pending",
      transaction: "",
      network: base.network,
    });
    const fetch = vi.fn(
      async () =>
        new Response("{}", {
          status: 402,
          headers: { "PAYMENT-RESPONSE": pending },
        }),
    );

    const result = await submit({ ...options(fetch), attempts: 3 });

    expect(result.kind).toBe("pending");
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("returns the server's new 402 when it refuses the payment", async () => {
    const again = {
      ...required([base]),
      error: "This payment has already been used",
    };
    const fetch = vi.fn(
      async () =>
        new Response("<html>", {
          status: 402,
          headers: { "PAYMENT-REQUIRED": encodePaymentRequiredHeader(again) },
        }),
    );

    const result = await submit(options(fetch));

    expect(result).toEqual({ kind: "refused", required: again });
  });

  it("fails on any other answer", async () => {
    const fetch = vi.fn(async () => new Response("nope", { status: 500 }));
    expect((await submit(options(fetch))).kind).toBe("failed");
  });
});
