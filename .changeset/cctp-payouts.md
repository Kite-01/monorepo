---
"@kite-01/sdk": minor
"@kite-01/mcp": minor
---

CCTP payouts: apps take `payoutChainId` and `payoutAddress`; transfers carry `settlement`, `settlementReason` and `payout`, whose `attested` says whether Circle attested the burn; chains report `CCTPPayout`; `transfers.retryPayout` (root key) retries a failed payout. `WebhookEvent` takes the `Payout` category, with `PayoutEventData` and `PayoutStatus`, and `ChainEventData` gains `CCTPPayout`. `overview.gas` (root key) reports the operator's gas on each chain, flagging those too low to keep settling.
