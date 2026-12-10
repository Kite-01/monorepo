---
"@kite-01/x402": major
---

Rebuilt on x402's own resource server. `kiteResourceServer()` gives x402's `x402ResourceServer` with Kite as its facilitator, and `kiteAccepts()` is a route's `accepts`, priced in a fiat currency on every chain the app takes x402 on. Protect routes with x402's official middleware, such as `@x402/express`; `@kite-01/x402/elysia` has one for Elysia. Payments now settle after the route answers, only when it answers below 400.

Removed: the per-route `x402()` middleware, the Hono, Next.js, Express and Fastify adapters, the `settled` store, `requirePaymentId` and `free`. See MIGRATING.md.
