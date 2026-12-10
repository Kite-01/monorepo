import {
  kiteAccepts,
  kiteResourceServer,
  type KiteResourceServer,
} from "../src";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { options, stubKite, USDC, type StubKite } from "./stub";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { paymentMiddleware as expressPayment } from "@x402/express";
import { paymentMiddleware as honoPayment } from "@x402/hono";
import { decodePaymentRequiredHeader } from "@x402/core/http";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { Hono } from "hono";
import express from "express";

let kite: StubKite;

vi.mock("@kite-01/sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@kite-01/sdk")>()),
  Kite: vi.fn(function () {
    return kite;
  }),
}));

const url = "http://localhost/post";

const payer = () => {
  return new x402HTTPClient(
    registerExactEvmScheme(
      new x402Client().setSpendControls({ allowedAssets: true }),
      { signer: privateKeyToAccount(generatePrivateKey()) },
    ),
  );
};

type Send = (headers?: Record<string, string>) => Response | Promise<Response>;

const pay = async (send: Send, client = payer()) => {
  const unpaid = await send();
  const required = client.getPaymentRequiredResponse(
    (name) => unpaid.headers.get(name),
    await unpaid.json(),
  );

  const payment = await client.createPaymentPayload(required);

  return {
    required,
    payment,
    paid: await send(client.encodePaymentSignatureHeader(payment)),
  };
};

const hono = (server: KiteResourceServer, status = 200) => {
  const app = new Hono()
    .use(
      honoPayment(
        {
          "GET /post": {
            accepts: kiteAccepts(server, {
              price: "0.05",
              currency: "usd",
            }),
            description: "Today's article",
          },
        },
        server,
      ),
    )
    .get("/post", (c) => c.text("post", status as 200));

  return (headers?: Record<string, string>) => app.request(url, { headers });
};

let server: KiteResourceServer;

beforeEach(async () => {
  kite = stubKite();
  server = await kiteResourceServer(options);
});

describe("kiteResourceServer", () => {
  it("offers every network Kite takes x402 on for the app", () => {
    expect(server.networks).toEqual(["eip155:84532", "stellar:testnet"]);
  });

  it("refuses a network Kite doesn't take", () => {
    expect(() =>
      kiteAccepts(server, {
        price: "1",
        currency: "USD",
        networks: ["eip155:1"],
      }),
    ).toThrow("Kite takes no x402 payments on eip155:1");
  });

  it("refuses a price that isn't positive", () => {
    expect(() => kiteAccepts(server, { price: "0", currency: "USD" })).toThrow(
      "price must be a positive amount",
    );
  });
});

describe("with x402's own middleware", () => {
  it("answers the standard 402 with Kite's offers", async () => {
    const response = await hono(server)();

    expect(response.status).toBe(402);
    expect(await response.json()).toEqual({ error: "Payment required" });

    const required = decodePaymentRequiredHeader(
      response.headers.get("PAYMENT-REQUIRED")!,
    );

    expect(required.error).toBe("Payment required");
    expect(required.resource).toMatchObject({
      url,
      description: "Today's article",
    });

    expect(required.accepts).toEqual([
      {
        scheme: "exact",
        network: "eip155:84532",
        asset: USDC,
        amount: "50000",
        payTo: `0x${"1".padStart(40, "0")}`,
        maxTimeoutSeconds: 120,
        extra: {
          name: "USDC",
          version: "2",
          kite: {
            price: "0.05",
            currency: "USD",
            network: expect.objectContaining({ name: "Base Sepolia" }),
          },
        },
      },
      expect.objectContaining({
        network: "stellar:testnet",
        amount: "500000",
        maxTimeoutSeconds: 120,
      }),
    ]);
  });

  it("asks Kite once for every network's offer", async () => {
    const send = hono(server);
    await send();
    await send();

    expect(kite.x402.offers).toHaveBeenCalledTimes(1);
    expect(kite.x402.offers).toHaveBeenCalledWith({
      body: {
        price: "0.05",
        currency: "USD",
      },
    });
  });

  it("settles a payment once the route has answered", async () => {
    const { paid } = await pay(hono(server));

    expect(paid.status).toBe(200);
    expect(await paid.text()).toBe("post");
    expect(paid.headers.get("PAYMENT-RESPONSE")).toBeTruthy();
    expect(paid.headers.get("cache-control")).toContain("private");
    expect(kite.x402.verify).toHaveBeenCalledTimes(1);
    expect(kite.x402.settle).toHaveBeenCalledTimes(1);
    expect(kite.x402.settle.mock.calls[0]![0].body).toMatchObject({
      x402Version: 2,
      paymentRequirements: {
        payTo: `0x${"1".padStart(40, "0")}`,
      },
    });
  });

  it("doesn't charge for a route that failed", async () => {
    const { paid } = await pay(hono(server, 500));

    expect(paid.status).toBe(500);
    expect(kite.x402.settle).not.toHaveBeenCalled();
  });

  it("takes a payment for an offer Kite has since replaced", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const send = hono(server);
    const client = payer();
    const unpaid = await send();
    const required = client.getPaymentRequiredResponse(
      (name) => unpaid.headers.get(name),
      await unpaid.json(),
    );

    const payment = await client.createPaymentPayload(required);

    kite.renew();
    vi.setSystemTime(Date.now() + 60_000);
    const fresh = decodePaymentRequiredHeader(
      (await send()).headers.get("PAYMENT-REQUIRED")!,
    );

    expect(fresh.accepts[0]!.payTo).not.toBe(required.accepts[0]!.payTo);

    const paid = await send(client.encodePaymentSignatureHeader(payment));
    vi.useRealTimers();

    expect(paid.status).toBe(200);
  });

  it("asks again while Kite is still confirming, then answers settlement_pending", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    kite.x402.settle.mockResolvedValue({
      data: {
        success: false,
        errorReason: "settlement_pending",
        transaction: "",
        network: "eip155:84532",
      },
    } as never);

    const paying = pay(hono(server));
    await vi.runAllTimersAsync();
    const { paid } = await paying;
    vi.useRealTimers();

    expect(kite.x402.settle).toHaveBeenCalledTimes(4);
    expect(paid.status).toBe(402);
    expect(
      new x402HTTPClient(new x402Client()).getPaymentSettleResponse((name) =>
        paid.headers.get(name),
      ),
    ).toMatchObject({ success: false, errorReason: "settlement_pending" });
  });

  it("works with @x402/express", async () => {
    const app = express()
      .use(
        expressPayment(
          {
            "GET /post": {
              accepts: kiteAccepts(server, {
                price: "0.05",
                currency: "USD",
              }),
            },
          },
          server,
        ),
      )
      .get("/post", (_req, res) => {
        res.send("post");
      });

    const listening = app.listen(0);
    const { port } = listening.address() as { port: number };

    try {
      const { paid } = await pay((headers) =>
        fetch(`http://localhost:${port}/post`, { headers }),
      );

      expect(paid.status).toBe(200);
      expect(await paid.text()).toBe("post");
      expect(paid.headers.get("PAYMENT-RESPONSE")).toBeTruthy();
    } finally {
      listening.close();
    }
  });
});
