# @kite-01/x402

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
