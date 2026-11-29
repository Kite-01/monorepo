# @kite-01/x402

## 0.1.1

### Patch Changes

- b124f1f: Tie each offer to its route's price and currency through the quote's `meta`, not its `reference`: Kite keeps quote references unique per app, so every offer after the first was refused with a 409.

## 0.1.0

### Minor Changes

- d7d744f: New package: x402 middleware that charges per request through a Kite server's facilitator, with adapters for Hono, Elysia, Next.js, Express and Fastify.

### Patch Changes

- Updated dependencies [3672eff]
  - @kite-01/sdk@2.5.0
