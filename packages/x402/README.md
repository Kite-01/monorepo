# @kite-01/x402

Charge per request with [x402](https://x402.org), using a [Kite](https://github.com/Kite-01/server) server as the facilitator. Your server is the seller: a protected route answers `402 Payment Required` with one offer per chain your Kite app accepts, and when an x402 client pays, Kite verifies and settles the payment before the route runs. Any standard x402 v2 client can pay.

```sh
npm install @kite-01/x402
```

## Options

```ts
const options = {
  baseUrl: "https://pay.example.com",
  price: 0.05,
  currency: "USD",
  auth: {
    apiKeyId: process.env.KITE_API_KEY_ID,
    privateKey: process.env.KITE_PRIVATE_KEY,
  },
};
```

- `baseUrl`: your Kite server. There's no default; anyone can run their own.
- `price` and `currency`: what each request costs, in any currency Kite prices payment links in (USD, GBP and so on). It's offered on every chain your Kite app takes x402 payments on, and Kite converts it to each chain's settlement token the way it prices payment links. A chain Kite can't price, for example because its fees are more than the price, is left out for a minute, with a warning.
- `auth`: passed to `@kite-01/sdk`'s `Kite`. The API key needs the `x402`, `quotes:write` and `Transfer:Read` scopes.
- `description`: what the route sells, such as "Today's article". It's sent as the 402's `resource.description`, so agents read it and the paywall shows it under the price.
- `extensions`: sent as the 402's `extensions`, for x402 extensions such as `bazaar` discovery.
- `free(request)`: return `true` to let a request through without paying. By default every request is charged.
- `settled`: where settled payments are recorded (see below).
- `paywall`: the page a browser gets instead of the JSON 402, so a person can pay too (see below).

Create one middleware per route price and currency. Each keeps one open offer per chain and reuses it until Kite stops accepting it, because every new offer opens a transfer, and on NEAR that pays a storage deposit. Each offer's quote carries the route's price and currency in its `meta`, and a payment is only accepted for an offer with the same ones. As with any x402 server, routes with the same price and currency accept each other's payments.

## Hono

```ts
import { x402 } from "@kite-01/x402/hono";

app.get("/post", x402(options), (c) => c.text("Paid content"));
```

## Elysia

```ts
import { x402 } from "@kite-01/x402/elysia";

app.get("/post", () => "Paid content", { beforeHandle: x402(options) });
```

## Next.js

A route handler, in `app/post/route.ts`:

```ts
import { withX402 } from "@kite-01/x402/next";

export const GET = withX402(options, () => new Response("Paid content"));
```

Or `middleware.ts` (`proxy.ts` from Next.js 16), with `config.matcher` choosing the paid routes:

```ts
import { x402 } from "@kite-01/x402/next";

export default x402(options);
export const config = { matcher: "/post" };
```

## Express

```ts
import { x402 } from "@kite-01/x402/express";

app.get("/post", x402(options), (req, res) => res.send("Paid content"));
```

## Fastify

```ts
import { x402 } from "@kite-01/x402/fastify";

app.get("/post", { preHandler: x402(options) }, async () => "Paid content");
```

## Anything with `Request` and `Response`

Bun, Deno, Cloudflare Workers and other frameworks without an adapter use the core. It returns either a `response` to send as it is, or the `headers` to add to your route's response:

```ts
import { x402 } from "@kite-01/x402";

const charge = x402(options);

Bun.serve({
  async fetch(request) {
    const { response, headers } = await charge(request);
    if (response) return response;

    return new Response("Paid content", { headers });
  },
});
```

## Count each payment once

Kite answers `settle` with success again for a payment that has already settled, so clients can retry safely. That would also let one payment unlock the route forever, so each settled payment is recorded and refused the second time. It's recorded by its transfer, which Kite finds from the payment's `payTo`, so any server sharing the record recognises it.

The record is an in-memory set by default. When several servers share the route, or it should survive restarts, pass anything with `has` and `add`:

```ts
x402({
  ...options,
  settled: {
    has: async (transferId) =>
      (await redis.sIsMember("x402:settled", transferId)) === 1,
    add: (transferId) => redis.sAdd("x402:settled", transferId),
  },
});
```

## Browsers

Without a `paywall`, a browser gets the same JSON 402 as an x402 client. With [`@kite-01/paywall`](../paywall), it gets a page that lists the chains your Kite app takes x402 payments on, connects a wallet for the one the payer picks, pays and loads the route:

```ts
import { paywall } from "@kite-01/paywall";

app.get("/post", x402({ ...options, paywall: paywall() }), (c) => c.html(post));
```

The page gets the route's price and each chain's name, icon and token. A request is from a browser when it accepts `text/html` and its user agent says `Mozilla`; everything else, including the page's own paid request, gets JSON or the route. Any object with `generateHtml(paymentRequired, config)` works as a `paywall`.

## Errors

Kite's refusals, such as a wrong amount or a transfer that's already reserved, come back as a `402` with Kite's message in `error`. A payment still being confirmed gets a `402` carrying only its `PAYMENT-RESPONSE`, so the client can retry with the same payment.

## License

[MIT](../../LICENSE)
