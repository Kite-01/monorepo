import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  decodePaymentResponseHeader,
  decodePaymentSignatureHeader,
  encodePaymentSignatureHeader,
} from "@x402/core/http";
import { KiteError } from "@kite-01/sdk";
import { x402 } from "../src";
import {
  conflict,
  offersOf,
  options,
  paymentFor,
  stubKite,
  type StubKite,
} from "./stub";

let kite: StubKite;

vi.mock("@kite-01/sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@kite-01/sdk")>()),
  Kite: vi.fn(function () {
    return kite;
  }),
}));

const url = "https://blog.test/post";

const unpaid = async (handle: ReturnType<typeof x402>) => {
  const result = await handle(new Request(url));
  return result.response!;
};

const paid = (handle: ReturnType<typeof x402>, signature: string) => {
  return handle(
    new Request(url, { headers: { "PAYMENT-SIGNATURE": signature } }),
  );
};

beforeEach(() => {
  kite = stubKite();
});

describe("x402", () => {
  it("answers an unpaid request with one offer per x402 chain", async () => {
    const response = await unpaid(x402(options));

    expect(response.status).toBe(402);
    const required = offersOf(response);
    expect(await response.json()).toEqual(required);
    expect(required.resource.url).toBe(url);
    expect(
      required.accepts.map(({ network, amount }) => ({ network, amount })),
    ).toEqual([
      { network: "stellar:testnet", amount: "500000" },
      { network: "eip155:84532", amount: "50000" },
      { network: "gno:test", amount: "500000" },
    ]);
    expect(kite.quotes.create).toHaveBeenCalledWith({
      body: {
        chainId: "gno",
        sourceTokenAddress: "ugnot",
        currency: "USD",
        price: "0.05",
        channel: "x402",
        meta: {
          x402: {
            price: "0.05",
            currency: "USD",
          },
        },
      },
    });
  });

  it("limits offers to the configured networks", async () => {
    const response = await unpaid(
      x402({ ...options, networks: ["eip155:84532"] }),
    );

    expect(offersOf(response).accepts.map((offer) => offer.network)).toEqual([
      "eip155:84532",
    ]);
  });

  it("names a configured network that this app cannot take", async () => {
    await expect(
      unpaid(x402({ ...options, networks: ["eip155:1"] })),
    ).rejects.toThrow("eip155:1");
  });

  it("prices offers in the route's currency", async () => {
    await unpaid(x402({ ...options, currency: "gbp" }));

    expect(kite.quotes.create).toHaveBeenCalledWith({
      body: expect.objectContaining({
        currency: "GBP",
        price: "0.05",
      }),
    });
  });

  it("reuses an open offer, and opens a new one once it stops answering", async () => {
    const handle = x402(options);

    const first = offersOf(await unpaid(handle)).accepts;
    expect(offersOf(await unpaid(handle)).accepts).toEqual(first);
    expect(kite.x402.pay).toHaveBeenCalledTimes(3);

    kite.x402.requirements.mockRejectedValueOnce(conflict("Quote has expired"));
    const third = offersOf(await unpaid(handle)).accepts;

    expect(kite.x402.pay).toHaveBeenCalledTimes(4);
    expect(third[0]!.payTo).not.toBe(first[0]!.payTo);
    expect(third[1]).toEqual(first[1]);
  });

  it("runs a paid request with PAYMENT-RESPONSE", async () => {
    const handle = x402(options);
    const signature = paymentFor(await unpaid(handle));

    const result = await paid(handle, signature);

    expect(result.response).toBeUndefined();
    expect(
      decodePaymentResponseHeader(result.headers!["PAYMENT-RESPONSE"]!),
    ).toMatchObject({ success: true, transaction: "0xhash" });
    expect(kite.x402.verify).toHaveBeenCalledOnce();
    expect(kite.x402.settle.mock.calls[0]![0].body).toMatchObject({
      x402Version: 2,
      paymentRequirements: { network: "stellar:testnet", amount: "500000" },
    });
  });

  it("unlocks once for the same payment sent twice", async () => {
    const handle = x402(options);
    const signature = paymentFor(await unpaid(handle));

    expect((await paid(handle, signature)).headers).toBeDefined();
    const again = await paid(handle, signature);

    expect(again.response!.status).toBe(402);
    expect(offersOf(again.response!).error).toBe(
      "This payment has already been used",
    );
    expect(kite.x402.settle).toHaveBeenCalledOnce();
  });

  it("lets a retry with the same payment id through", async () => {
    const handle = x402(options);
    const signature = paymentFor(
      await unpaid(handle),
      "stellar:testnet",
      "pay_1234567890123456",
    );

    expect((await paid(handle, signature)).headers).toBeDefined();
    const retry = await paid(handle, signature);

    expect(retry.response).toBeUndefined();
    expect(
      decodePaymentResponseHeader(retry.headers!["PAYMENT-RESPONSE"]!),
    ).toMatchObject({
      success: true,
      transaction: "0xhash",
      payer: "payer",
      network: "stellar:testnet",
    });
    expect(kite.x402.settle).toHaveBeenCalledTimes(2);
  });

  it("refuses a retry with the same payment id but another payment", async () => {
    const handle = x402(options);
    const signature = paymentFor(
      await unpaid(handle),
      "stellar:testnet",
      "pay_1234567890123456",
    );

    expect((await paid(handle, signature)).headers).toBeDefined();
    const forged = decodePaymentSignatureHeader(signature);
    forged.payload = { transaction: "forged" };
    const retry = await paid(handle, encodePaymentSignatureHeader(forged));

    expect(offersOf(retry.response!).error).toBe(
      "This payment has already been used",
    );
  });

  it("refuses a retry long after paying", async () => {
    const handle = x402(options);
    const signature = paymentFor(
      await unpaid(handle),
      "stellar:testnet",
      "pay_1234567890123456",
    );

    expect((await paid(handle, signature)).headers).toBeDefined();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 6 * 60_000);
    const retry = await paid(handle, signature);
    vi.restoreAllMocks();

    expect(offersOf(retry.response!).error).toBe(
      "This payment has already been used",
    );
    expect(kite.x402.settle).toHaveBeenCalledOnce();
  });

  it("requires a payment id when configured", async () => {
    const handle = x402({ ...options, requirePaymentId: true });
    const response = await unpaid(handle);
    const result = await paid(handle, paymentFor(response));

    expect(result.response!.status).toBe(400);
    expect(kite.x402.verify).not.toHaveBeenCalled();
  });

  it("refuses a payment for another price", async () => {
    const handle = x402(options);
    const signature = paymentFor(
      await unpaid(x402({ ...options, price: 0.01 })),
    );

    const { response } = await paid(handle, signature);

    expect(offersOf(response!).error).toBe(
      "This payment isn't for this resource",
    );
    expect(kite.x402.verify).not.toHaveBeenCalled();
  });

  it("refuses a payment for the same price in another currency", async () => {
    const handle = x402(options);
    const signature = paymentFor(
      await unpaid(x402({ ...options, currency: "GBP" })),
    );

    const { response } = await paid(handle, signature);

    expect(offersOf(response!).error).toBe(
      "This payment isn't for this resource",
    );
  });

  it("accepts a payment opened by another instance of the same route", async () => {
    const signature = paymentFor(await unpaid(x402(options)));

    const result = await paid(x402(options), signature);

    expect(result.headers).toBeDefined();
  });

  it("refuses a payment to an address Kite doesn't know", async () => {
    const handle = x402(options);
    const [accepted] = offersOf(await unpaid(handle)).accepts;
    const signature = encodePaymentSignatureHeader({
      x402Version: 2,
      accepted: {
        ...accepted!,
        payTo: "pay-unknown",
      },
      payload: {
        transaction: "signed",
      },
    });

    const { response } = await paid(handle, signature);

    expect(offersOf(response!).error).toBe(
      "This payment isn't for this resource",
    );
    expect(kite.x402.verify).not.toHaveBeenCalled();
  });

  it("passes a 409 from Kite through", async () => {
    const handle = x402(options);
    const signature = paymentFor(await unpaid(handle));
    kite.x402.verify.mockRejectedValueOnce(
      conflict("Payment amount does not match the quote"),
    );

    const { response } = await paid(handle, signature);

    expect(response!.status).toBe(409);
    expect(await response!.json()).toMatchObject({
      error: { message: "Payment amount does not match the quote" },
    });
  });

  it("retries settlement_pending once", async () => {
    const handle = x402(options);
    const signature = paymentFor(await unpaid(handle));
    const pending = {
      data: {
        success: false,
        errorReason: "settlement_pending",
        transaction: "0xhash",
        network: "stellar:testnet",
      },
    };

    kite.x402.settle.mockResolvedValueOnce(pending);
    expect((await paid(handle, signature)).headers).toBeDefined();
    expect(kite.x402.settle).toHaveBeenCalledTimes(2);

    const next = paymentFor(await unpaid(handle), "eip155:84532");
    kite.x402.settle
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce(pending);
    const { response } = await paid(handle, next);

    expect(response!.status).toBe(402);
    expect(response!.headers.has("PAYMENT-REQUIRED")).toBe(false);
    expect(
      decodePaymentResponseHeader(response!.headers.get("PAYMENT-RESPONSE")!),
    ).toMatchObject({ errorReason: "settlement_pending" });
  });

  it("rests a chain Kite can't price for a minute", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    kite.quotes.create.mockRejectedValueOnce(
      new KiteError(
        "Fees exceed the amount this payment settles for",
        400,
        "BadRequest",
      ),
    );

    const handle = x402(options);
    const networks = async () => {
      return offersOf(await unpaid(handle)).accepts.map((a) => a.network);
    };

    expect(await networks()).toEqual(["eip155:84532", "gno:test"]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Fees exceed"));
    expect(await networks()).toEqual(["eip155:84532", "gno:test"]);

    vi.advanceTimersByTime(60_001);

    expect(await networks()).toEqual([
      "stellar:testnet",
      "eip155:84532",
      "gno:test",
    ]);

    vi.useRealTimers();
  });

  it("lists the app's chains again after a minute", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { data } = await kite.chains.list();
    kite.chains.list.mockResolvedValueOnce({
      data: { data: data.data.filter((c) => c.id !== "gno") },
    });

    const handle = x402(options);
    const networks = async () => {
      return offersOf(await unpaid(handle)).accepts.map((a) => a.network);
    };

    expect(await networks()).toEqual(["stellar:testnet", "eip155:84532"]);
    expect(await networks()).toEqual(["stellar:testnet", "eip155:84532"]);

    vi.advanceTimersByTime(60_001);

    expect(await networks()).toEqual([
      "stellar:testnet",
      "eip155:84532",
      "gno:test",
    ]);

    vi.useRealTimers();
  });

  it("lets free() requests through without paying", async () => {
    const handle = x402({
      ...options,
      free: (request) => request.headers.get("accept") === "text/html",
    });

    const result = await handle(
      new Request(url, { headers: { accept: "text/html" } }),
    );

    expect(result).toEqual({ headers: {} });
    expect(kite.chains.list).not.toHaveBeenCalled();
  });
});
