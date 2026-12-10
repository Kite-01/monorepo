# @kite-01/x402

Kite as the facilitator for [x402](https://x402.org)'s own resource server. Protect routes with x402's official middleware, such as `@x402/express` or `@x402/hono`, and let a [Kite](https://github.com/Kite-01/server) server price, verify and settle the payments. A protected route answers `402 Payment Required` with one offer for each chain your Kite app takes x402 on, and any standard x402 v2 client can pay it.

```sh
npm install @kite-01/x402 @x402/express
```

Upgrading from 0.x? See [MIGRATING.md](MIGRATING.md).

## Express

```ts
import { kiteAccepts, kiteResourceServer } from "@kite-01/x402";
import { paymentMiddleware } from "@x402/express";

const server = await kiteResourceServer({
  baseUrl: "https://pay.example.com",
  auth: {
    apiKeyId: process.env.KITE_API_KEY_ID,
    privateKey: process.env.KITE_PRIVATE_KEY,
  },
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
  ),
);

app.get("/article", (req, res) => res.send("Paid content"));
```

Everything else is x402's: route patterns, `description`, `mimeType`, `unpaidResponseBody`, hooks and extensions such as `declareDiscoveryExtension` from `@x402/extensions/bazaar`. `@x402/hono`, `@x402/next` and the other official packages take the same `server`.

- `kiteResourceServer({ baseUrl, auth })` returns x402's `x402ResourceServer`, with Kite as its facilitator, Kite's `exact` scheme on every network the app takes x402 on, and the Bazaar and payment-identifier extensions registered. The API key needs the `x402` scope. It asks Kite once which networks those are, so restart after turning x402 on for another chain.
- `kiteAccepts(server, { price, currency, networks? })` is a route's `accepts`: one option per network, priced in any currency Kite prices payment links in, such as USD or GBP. Kite converts the price to each chain's settlement token the way it prices payment links. Pass `networks`, as CAIP-2 ids, to offer fewer.

## Elysia

There's no official Elysia middleware, so this package has one, built on `x402HTTPResourceServer` the same way `@x402/hono` is:

```ts
import { paymentMiddleware } from "@kite-01/x402/elysia";

new Elysia()
  .use(
    paymentMiddleware(
      {
        "GET /article": {
          accepts: kiteAccepts(server, { price: "0.05", currency: "USD" }),
        },
      },
      server,
    ),
  )
  .get("/article", () => "Paid content");
```

## Browsers

Pass a paywall as the middleware's fourth argument, and a browser gets a page to pay from instead of the JSON 402. [`@kite-01/paywall`](../paywall) lists every chain in the offer, with each chain's name, icon and token and the price as you set it, which Kite adds to each offer's `extra.kite`:

```ts
import { createPaywall } from "@kite-01/paywall";

app.use(paymentMiddleware(routes, server, undefined, createPaywall().build()));
```

## How it differs from a stock facilitator

These come from how Kite works, and are on purpose:

- **Each offer is a Kite transfer**, paid to its own contract, so `payTo` changes from offer to offer. Kite reuses an open offer for the same price and opens the next one before it expires. A payment signed for an offer that has since been replaced is still taken, as long as this server handed it out for the same price.
- **Requests to Kite are signed** with your API key.
- **A settlement can answer `settlement_pending`** while Kite is still confirming it. The facilitator client asks again a few times, a second apart (`pendingRetries`, 3 by default), then answers `402` with `settlement_pending` in `PAYMENT-RESPONSE`. The client can retry with the same payment: Kite finishes the settlement either way.
- **One route is offered on several chains**, one option per chain.

A refused payment answers `402` with Kite's reason, such as `offer_expired` or `invalid_payment_requirements`. Kite being unreachable answers `502`, as with any facilitator. The payment is settled only once the route has answered below `400`, so a route that fails doesn't charge the payer.

## License

[MIT](../../LICENSE)
