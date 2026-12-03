---
"@kite-01/sdk": minor
"@kite-01/mcp": minor
---

CCTP payouts: apps take `payoutChainId` and `payoutAddress`; transfers carry `settlement`, `settlementReason` and `payout`; chains report `cctpPayout`; `transfers.retryPayout` (root key) retries a failed payout. `WebhookEvent` takes the `Payout` category, with `PayoutEventData` and `PayoutStatus`, and `ChainEventData` gains `cctpPayout`.
