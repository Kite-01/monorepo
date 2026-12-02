---
"@kite-01/sdk": minor
---

The client covers quote channels (`checkout` or `x402`), the x402 switches on apps, chains and app chains, the payout minimum, and system webhooks. `WebhookEvent` takes the `Chain` category, sent only to system webhooks (root key, no app), with `ChainEventData` and `ChainStatus` (`Live`, `Deactivated`, `Deleted`) for its payload.
