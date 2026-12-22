# @kite-01/x402

## 2.0.2

### Patch Changes

- 2dba006: Send the route's price and currency as the offer on x402 verify and settle requests, use them in the payment requirements built from an accepted payment, and resolve `accepts` price and currency per request when they are functions.
- Updated dependencies [2dba006]
  - @kite-01/sdk@3.6.5

## 2.0.1

### Patch Changes

- 753dcee: Keep Kite's `extra.kite` paywall data out of verify and settle requests: the facilitator client now removes it from both the payment requirements and the payload's accepted requirement. Route network scopes are sent to Kite when offers are requested instead, so routes with different scopes keep separate offers.
- Updated dependencies [753dcee]
  - @kite-01/sdk@3.6.3

## 2.0.0

### Major Changes

- f2ffed9: Updated exports and documentation

## 1.1.0

### Minor Changes

- 960396f: Discover the current chains and fetch offers fresh on every 402, keep a failing chain from breaking the whole payment, and accept `networks: { include, exclude }` filters.

## 1.0.0

### Major Changes

- 076c2f2: Rebuilt on x402's own resource server. `kiteResourceServer()` gives x402's `x402ResourceServer` with Kite as its facilitator, and `kiteAccepts()` is a route's `accepts`, priced in a fiat currency on every chain the app takes x402 on. Protect routes with x402's official middleware, such as `@x402/express`; `@kite-01/x402/elysia` has one for Elysia. Payments now settle after the route answers, only when it answers below 400.

  Removed: the per-route `x402()` middleware, the Hono, Next.js, Express and Fastify adapters, the `settled` store, `requirePaymentId` and `free`. See MIGRATING.md.

### Patch Changes

- Updated dependencies [076c2f2]
  - @kite-01/sdk@3.6.0

## 0.5.2

### Patch Changes

- e836feb: List the app's x402 chains again every minute, so a chain turned on later is offered without a restart.

## 0.5.1

### Patch Changes

- f4a9bc9: A retry with a payment id is let through only for the same signed payment, confirmed by Kite, within 5 minutes of it settling. Before, any request with the id and payment address of a settled payment was let through, at any time.

## 0.5.0

### Minor Changes

- 4ca0335: Add x402 payment identifiers, Bazaar discovery metadata and network filtering; expose the discovery catalog in the MCP server; redirect paywall receipts to payment-link return URLs.

  Payment-link agents must now request `/pay/:id?channel=x402`; plain `/pay/:id` URLs always serve checkout.

### Patch Changes

- Updated dependencies [4ca0335]
  - @kite-01/sdk@3.2.0

## 0.4.0

### Minor Changes

- 694d708: `extensions` option, sent as the 402's `extensions`.

## 0.3.0

### Minor Changes

- 389126a: Offers are opened from x402 quotes (`channel: "x402"`), which Kite now requires at `/x402/pay`. This needs a Kite server with quote channels; an older server may reject the `channel` field. When Kite refuses x402 for the app or a chain, its reason ("x402 isn't enabled for this app", "This app doesn't accept x402 on Base") reaches the warning and the 402 challenge.

### Patch Changes

- Updated dependencies [26c21f1]
- Updated dependencies [389126a]
  - @kite-01/sdk@3.0.0

## 0.2.0

### Minor Changes

- 110e975: Add `paywall`: a browser's unpaid request gets that page instead of the JSON 402, with the route's price and each chain's name, icon and token. Use `paywall()` from `@kite-01/paywall`. Add `description`, sent as the 402's `resource.description`.

## 0.1.1

### Patch Changes

- b124f1f: Tie each offer to its route's price and currency through the quote's `meta`, not its `reference`: Kite keeps quote references unique per app, so every offer after the first was refused with a 409.

## 0.1.0

### Minor Changes

- d7d744f: New package: x402 middleware that charges per request through a Kite server's facilitator, with adapters for Hono, Elysia, Next.js, Express and Fastify.

### Patch Changes

- Updated dependencies [3672eff]
  - @kite-01/sdk@2.5.0
