---
"@kite-01/sdk": major
---

The client covers quote channels (`checkout` or `x402`), the x402 switches on apps, chains and app chains, and system webhooks. Payouts through NEAR Intents are gone: `apps` lose `payoutAsset` and `payoutAddress`, transfers lose `payout`, and `tokens.listPayouts` is removed. `WebhookEvent` takes the `Chain` category, sent only to system webhooks (root key, no app), with `ChainEventData` and `ChainStatus` (`Live`, `Deactivated`, `Deleted`) for its payload.
