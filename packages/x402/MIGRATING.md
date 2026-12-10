# Migrating to @kite-01/x402 1.0

1.0 drops the per-route `x402(options)` middleware and the Kite adapters for Hono, Next.js, Express and Fastify. Protect routes with x402's own middleware instead, with Kite as its facilitator. It needs a Kite server that has `POST /api/x402/offers`.

## Before

```ts
import { x402 } from "@kite-01/x402/express";

app.get(
  "/article",
  x402({
    baseUrl: "https://pay.example.com",
    auth,
    price: 0.05,
    currency: "USD",
    description: "Today's article",
    paywall: paywall(),
  }),
  (req, res) => res.send("Paid content"),
);
```

## After

```ts
import { kiteAccepts, kiteResourceServer } from "@kite-01/x402";
import { paymentMiddleware } from "@x402/express";
import { createPaywall } from "@kite-01/paywall";

const server = await kiteResourceServer({
  baseUrl: "https://pay.example.com",
  auth,
});

app.use(
  paymentMiddleware(
    {
      "GET /article": {
        accepts: kiteAccepts(server, { price: "0.05", currency: "USD" }),
        description: "Today's article",
      },
    },
    server,
    undefined,
    createPaywall().build(),
  ),
);

app.get("/article", (req, res) => res.send("Paid content"));
```

## Options

| 0.x option                                         | 1.0                                                                                                                                                                                             |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `baseUrl`, `auth`                                  | `kiteResourceServer({ baseUrl, auth })`. The key needs only the `x402` scope.                                                                                                                   |
| `price`, `currency`, `networks`                    | `kiteAccepts(server, { price, currency, networks })`                                                                                                                                            |
| `description`, `serviceName`, `tags`, `iconUrl`    | The route config's own fields                                                                                                                                                                   |
| `extensions`                                       | The route config's `extensions`, such as `declareDiscoveryExtension(...)`                                                                                                                       |
| `requirePaymentId`                                 | `extensions: declarePaymentIdentifierExtension(true)`, from `@x402/extensions/payment-identifier`. It's no longer always declared.                                                              |
| `free(request)`                                    | `x402HTTPResourceServer.onProtectedRequest`, with `grantAccess`                                                                                                                                 |
| `settled`                                          | Gone: Kite's `verify` refuses a payment that has already been used. A retry with the same payment-identifier id within five minutes of settling gets the same answer, as the extension intends. |
| `paywall`                                          | The middleware's fourth argument                                                                                                                                                                |
| `@kite-01/x402/elysia`'s `x402`                    | `paymentMiddleware` from `@kite-01/x402/elysia`, used with `.use()`                                                                                                                             |
| `@kite-01/x402/hono`, `next`, `express`, `fastify` | `@x402/hono`, `@x402/next`, `@x402/express`, or `@x402/core`'s `x402HTTPResourceServer` for Fastify                                                                                             |

## What changes for clients

- The payment is settled after the route answers, and only when it answers below `400`. A route that throws or fails doesn't charge.
- The 402 carries the terms in `PAYMENT-REQUIRED` only. Its body is `{ "error": "Payment required" }`, or the route's `unpaidResponseBody`.
- A payment for another route's price is refused with `No matching payment requirements`, where 0.x said `This payment isn't for this resource`.
- Paid responses get `Cache-Control: private`.
