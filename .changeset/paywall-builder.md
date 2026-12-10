---
"@kite-01/paywall": major
---

Built like `@x402/paywall`: `createPaywall().withNetwork(kiteEvm).withConfig({ appName }).build()`, with `paywall()` kept as `createPaywall().build()`. It takes x402's `PaywallConfig`, using `appName` as the name wallets show, and reads the price and each chain's display from the offers' `extra.kite`. A paid HTML page now replaces the paywall through `innerHTML`, as x402's own paywall does.

Removed: `paymentComplete()`, the `./wallets` export, the redirect to a receipt's `returnUrl`, and NEAR.
