# @kite-01/x402

Kite as the facilitator for [x402](https://x402.org)'s own resource server. Protect routes with x402's official middleware, such as `@x402/express` or `@x402/hono`, and let a [Kite](https://github.com/Kite-01/server) server price, verify and settle the payments. A protected route answers `402 Payment Required` with one offer for each chain your Kite app takes x402 on, and any standard x402 v2 client can pay it.

```sh
npm install @kite-01/x402 @x402/express
```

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
        accepts: kiteAccepts(server, {
          price: "0.05",
          currency: "USD",
        }),
        description: "Today's article",
      },
    },
    server,
  ),
);

app.get("/article", (req, res) => res.send("Paid content"));
```

Everything else is x402's: route patterns, `description`, `mimeType`, `unpaidResponseBody`, hooks and extensions such as `declareDiscoveryExtension` from `@x402/extensions/bazaar`. `@x402/hono`, `@x402/next` and the other official packages take the same `server`.

- `kiteResourceServer({ baseUrl, auth })` returns x402's `x402ResourceServer`, with Kite as its facilitator, Kite's `exact` scheme on every network the app takes x402 on, and the Bazaar and payment-identifier extensions registered. The API key needs the `x402` scope. Turning x402 on for another chain in the dashboard needs no restart: each 402 asks Kite for the current chains and offers.

- `kiteAccepts(server, { price, currency, networks? })` is a route's `accepts`: one option per network, priced in any currency Kite prices payment links in, such as USD or GBP. Kite converts the price to each chain's settlement token the way it prices payment links. `networks` takes `{ include?, exclude? }`: `include` narrows the live list, while `exclude` removes chains from it and also covers chains enabled later. An id in both `include` and `exclude` throws. Every 402 asks Kite for fresh offers; nothing is cached between requests.

If Kite can't make an offer on one chain at that moment, the other chains are still offered in the 402 instead of the whole payment failing.

## Browsers

Pass a paywall as the middleware's fourth argument, and a browser gets a page to pay from instead of the JSON 402. [`@kite-01/paywall`](../paywall) lists every chain in the offer, with each chain's name, icon and token and the price as you set it, which Kite adds to each offer's `extra.kite`:

```ts
import { createPaywall } from "@kite-01/paywall";

app.use(paymentMiddleware(routes, server, undefined, createPaywall().build()));
```

## License

[MIT](../../LICENSE)
