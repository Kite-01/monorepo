import {
  accepts,
  x402ResourceServer,
  type Kite_x402ResourceServer,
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
import type { KiteAcceptsOptions } from "../src/types";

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

const hono = (
  server: Kite_x402ResourceServer,
  status = 200,
  opts: KiteAcceptsOptions = { price: "0.05", currency: "usd" },
) => {
  const app = new Hono()
    .use(
      honoPayment(
        {
          "GET /post": {
            accepts: accepts(server, opts),
            description: "Today's article",
          },
        },
        server,
      ),
    )
    .get("/post", (c) => c.text("post", status as 200));

  return (headers?: Record<string, string>) => app.request(url, { headers });
};

const acceptsOf = async (send: Send) => {
  const response = await send();
  expect(response.status).toBe(402);

  return decodePaymentRequiredHeader(
    response.headers.get("PAYMENT-REQUIRED")!,
  ).accepts.map((requirement) => requirement.network);
};

let server: Kite_x402ResourceServer;

beforeEach(async () => {
  kite = stubKite();
  server = await x402ResourceServer(options);
});

describe("Kite x402ResourceServer", () => {
  it("offers every network Kite takes x402 on for the app", async () => {
    expect(await acceptsOf(hono(server))).toEqual([
      "eip155:84532",
      "stellar:testnet",
    ]);
  });

  it("refuses a price that isn't positive", () => {
    expect(() => accepts(server, { price: "0", currency: "USD" })).toThrow(
      "price must be a positive amount",
    );
  });

  it("picks up a chain enabled after the route was built", async () => {
    const send = hono(server);

    kite.addNetwork("eip155:8453", {
      name: "Base",
      symbol: "USDC",
      decimals: 6,
      rpcUrls: [],
    });

    expect(await acceptsOf(send)).toContain("eip155:8453");
  });
});

describe("network filters", () => {
  it("offers only the included networks", async () => {
    const send = hono(server, 200, {
      price: "0.05",
      currency: "USD",
      networks: { include: ["stellar:testnet"] },
    });

    expect(await acceptsOf(send)).toEqual(["stellar:testnet"]);
  });

  it("leaves out excluded networks and applies to chains added later", async () => {
    kite.addNetwork("eip155:8453", {
      name: "Base",
      symbol: "USDC",
      decimals: 6,
      rpcUrls: [],
    });

    const send = hono(server, 200, {
      price: "0.05",
      currency: "USD",
      networks: { exclude: ["eip155:8453"] },
    });

    expect(await acceptsOf(send)).toEqual(["eip155:84532", "stellar:testnet"]);
  });

  it("applies include and a disjoint exclude together", async () => {
    const send = hono(server, 200, {
      price: "0.05",
      currency: "USD",
      networks: {
        include: ["eip155:84532"],
        exclude: ["stellar:testnet"],
      },
    });

    expect(await acceptsOf(send)).toEqual(["eip155:84532"]);
  });

  it("asks Kite for offers scoped to the route's networks", async () => {
    const send = hono(server, 200, {
      price: "0.05",
      currency: "USD",
      networks: {
        include: ["stellar:testnet"],
        exclude: ["eip155:84532"],
      },
    });

    expect(await acceptsOf(send)).toEqual(["stellar:testnet"]);
    expect(kite.x402.offers.mock.calls.at(-1)![0].body).toMatchObject({
      price: "0.05",
      currency: "USD",
      networks: ["stellar:testnet"],
      exclude: ["eip155:84532"],
    });
  });

  it("throws when an id is in both include and exclude", async () => {
    const send = hono(server, 200, {
      price: "1",
      currency: "USD",
      networks: {
        include: ["eip155:84532"],
        exclude: ["eip155:84532"],
      },
    });

    const response = await send();
    expect(response.status).toBe(500);
  });

  it("throws when include names a network Kite doesn't take", async () => {
    const send = hono(server, 200, {
      price: "1",
      currency: "USD",
      networks: { include: ["eip155:1"] },
    });

    const response = await send();
    expect(response.status).toBe(500);
  });

  it("ignores an unknown exclude", async () => {
    const send = hono(server, 200, {
      price: "0.05",
      currency: "USD",
      networks: { exclude: ["eip155:1"] },
    });

    expect(await acceptsOf(send)).toEqual(["eip155:84532", "stellar:testnet"]);
  });

  it("treats an empty include as no restriction", async () => {
    const send = hono(server, 200, {
      price: "0.05",
      currency: "USD",
      networks: { include: [] },
    });

    expect(await acceptsOf(send)).toEqual(["eip155:84532", "stellar:testnet"]);
  });
});

describe("dynamic price and currency", () => {
  it("prices each request from the request context", async () => {
    const send = hono(server, 200, {
      price: (ctx) => ctx.adapter.getHeader("x-price") ?? "0.05",
      currency: "usd",
    });

    const first = await send({ "x-price": "0.25" });
    expect(first.status).toBe(402);
    expect(
      decodePaymentRequiredHeader(first.headers.get("PAYMENT-REQUIRED")!)
        .accepts[0],
    ).toMatchObject({ amount: "250000" });

    await send({ "x-price": "0.5" });
    expect(kite.x402.offers.mock.calls.at(-1)![0].body).toMatchObject({
      price: "0.5",
      currency: "USD",
    });
  });

  it("resolves the currency per request and uppercases it", async () => {
    const send = hono(server, 200, {
      price: "0.25",
      currency: (ctx) => ctx.adapter.getHeader("x-currency") ?? "usd",
    });

    await send({ "x-currency": "gbp" });
    expect(kite.x402.offers.mock.calls.at(-1)![0].body).toMatchObject({
      price: "0.25",
      currency: "GBP",
    });
  });

  it("sends the resolved price and currency as the offer when settling", async () => {
    const send = hono(server, 200, {
      price: (ctx) => ctx.adapter.getHeader("x-price") ?? "0.05",
      currency: "usd",
    });
    const client = payer();
    const unpaid = await send({ "x-price": "0.25" });
    const required = client.getPaymentRequiredResponse(
      (name) => unpaid.headers.get(name)!,
      await unpaid.json(),
    );
    const payment = await client.createPaymentPayload(required);
    const paid = await send({
      ...client.encodePaymentSignatureHeader(payment),
      "x-price": "0.25",
    });

    expect(paid.status).toBe(200);
    expect(kite.x402.verify).toHaveBeenCalledTimes(1);
    expect(kite.x402.settle).toHaveBeenCalledTimes(1);
    expect(kite.x402.settle.mock.calls[0]![0].body).toMatchObject({
      offer: { price: "0.25", currency: "USD" },
      paymentRequirements: { amount: "250000" },
    });
  });

  it("refuses an invalid dynamic price", async () => {
    const send = hono(server, 200, {
      price: (ctx) => ctx.adapter.getHeader("x-price") ?? "0.05",
      currency: "USD",
    });

    const response = await send({ "x-price": "0" });
    expect(response.status).toBe(500);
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
            maxTimeoutSeconds: 120,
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

  it("leaves out a network Kite can't offer right now", async () => {
    kite.drop("stellar:testnet");

    const required = await acceptsOf(hono(server));

    expect(required).toEqual(["eip155:84532"]);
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

  it("keeps Kite's paywall data out of what the facilitator receives", async () => {
    const { paid } = await pay(hono(server));

    expect(paid.status).toBe(200);
    const verifyBody = kite.x402.verify.mock.calls[0]![0].body;
    const settleBody = kite.x402.settle.mock.calls[0]![0].body;

    for (const body of [verifyBody, settleBody]) {
      expect(body.paymentRequirements.extra).toEqual({
        name: "USDC",
        version: "2",
      });
      expect(body.paymentPayload.accepted.extra).toEqual({
        name: "USDC",
        version: "2",
      });
      expect(body.offer).toEqual({ price: "0.05", currency: "USD" });
    }
  });

  it("refuses an offer for a cheaper route", async () => {
    const app = new Hono()
      .use(
        honoPayment(
          {
            "GET /cheap": {
              accepts: accepts(server, { price: "0.05", currency: "USD" }),
              description: "Cheap",
            },
            "GET /dear": {
              accepts: accepts(server, { price: "50", currency: "USD" }),
              description: "Dear",
            },
          },
          server,
        ),
      )
      .get("/cheap", (c) => c.text("cheap"))
      .get("/dear", (c) => c.text("dear"));

    const send = (path: string) => (headers?: Record<string, string>) =>
      app.request(`http://localhost${path}`, { headers });
    const client = payer();
    const unpaid = await send("/cheap")();
    const required = client.getPaymentRequiredResponse(
      (name) => unpaid.headers.get(name),
      await unpaid.json(),
    );
    const payment = await client.createPaymentPayload(required);

    const response = await send("/dear")(
      client.encodePaymentSignatureHeader(payment),
    );

    expect(response.status).toBe(402);
    expect(kite.x402.verify).not.toHaveBeenCalled();
    expect(kite.x402.settle).not.toHaveBeenCalled();
  });

  it("sends the route's price when accepted extra was edited", async () => {
    const app = new Hono()
      .use(
        honoPayment(
          {
            "GET /cheap": {
              accepts: accepts(server, { price: "0.05", currency: "USD" }),
              description: "Cheap",
            },
            "GET /dear": {
              accepts: accepts(server, { price: "50", currency: "USD" }),
              description: "Dear",
            },
          },
          server,
        ),
      )
      .get("/cheap", (c) => c.text("cheap"))
      .get("/dear", (c) => c.text("dear"));

    const send = (path: string) => (headers?: Record<string, string>) =>
      app.request(`http://localhost${path}`, { headers });
    const client = payer();
    const unpaid = await send("/cheap")();
    const required = client.getPaymentRequiredResponse(
      (name) => unpaid.headers.get(name),
      await unpaid.json(),
    );
    const payment = await client.createPaymentPayload(required);
    const accepted = payment.accepted as {
      extra?: { kite?: { price?: string } };
    };
    accepted.extra!.kite!.price = "50";

    const response = await send("/dear")(
      client.encodePaymentSignatureHeader(payment),
    );

    expect(response.status).toBe(200);
    expect(kite.x402.verify).toHaveBeenCalledTimes(1);
    expect(kite.x402.settle).toHaveBeenCalledTimes(1);
    const bodies = [
      kite.x402.verify.mock.calls[0]![0].body,
      kite.x402.settle.mock.calls[0]![0].body,
    ];

    for (const body of bodies) {
      expect(body.paymentRequirements.extra).toEqual({
        name: "USDC",
        version: "2",
      });
      expect(body.paymentPayload.accepted.extra).toEqual({
        name: "USDC",
        version: "2",
      });
      expect(body.offer).toEqual({ price: "50", currency: "USD" });
    }
  });

  it("forwards the offer for a standard price and payTo route", async () => {
    const offer = (await server.offers.current("0.05", "USD")).get(
      "eip155:84532",
    )!;
    const app = new Hono()
      .use(
        honoPayment(
          {
            "GET /post": {
              accepts: {
                scheme: "exact",
                network: "eip155:84532",
                payTo: async () => offer.payTo,
                price: async () => ({
                  amount: offer.amount,
                  asset: offer.asset,
                  extra: offer.extra,
                }),
                maxTimeoutSeconds: offer.maxTimeoutSeconds,
                extra: offer.extra,
              },
              description: "Today's article",
            },
          },
          server,
        ),
      )
      .get("/post", (c) => c.text("post"));

    const { paid } = await pay((headers) => app.request(url, { headers }));

    expect(paid.status).toBe(200);
    expect(await paid.text()).toBe("post");
    expect(kite.x402.verify).toHaveBeenCalledTimes(1);
    expect(kite.x402.settle).toHaveBeenCalledTimes(1);
    expect(kite.x402.verify.mock.calls[0]![0].body.offer).toEqual({
      price: "0.05",
      currency: "USD",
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
              accepts: accepts(server, {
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
