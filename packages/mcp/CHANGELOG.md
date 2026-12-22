# @kite-01/mcp

## 0.8.5

### Patch Changes

- 2dba006: Add the optional `offer` price and currency to x402 verify and settle requests.
- Updated dependencies [2dba006]
  - @kite-01/sdk@3.6.5

## 0.8.4

### Patch Changes

- 2003eea: Add `transfers.resolve` for settling or refunding a failed x402 transfer whose funds are held for manual resolution.
- Updated dependencies [2003eea]
  - @kite-01/sdk@3.6.4

## 0.8.3

### Patch Changes

- 753dcee: Add the optional `exclude` network list to `x402.offers`, matching the server's scoped x402 offers.
- Updated dependencies [753dcee]
  - @kite-01/sdk@3.6.3

## 0.8.2

### Patch Changes

- e82c74f: Tokens carry an optional CoinGecko id, and a chain's USD-pegged token is now optional in the spec: chains without one price their tokens in USD through CoinGecko. Regenerated the SDK and MCP schemas from the updated spec.
- Updated dependencies [e82c74f]
  - @kite-01/sdk@3.6.2

## 0.8.1

### Patch Changes

- f8f4a54: The spec's transfer input union includes the deprecated NEAR shape again, so transfers made before NEAR was removed validate and list instead of failing response validation. Regenerated the SDK and MCP schemas from the updated spec.
- Updated dependencies [f8f4a54]
  - @kite-01/sdk@3.6.1

## 0.8.0

### Minor Changes

- 076c2f2: `x402.offers()` prices a resource on every network the app takes x402 on, in one call. `x402.verify()` and `x402.settle()` return refusals as results, with an `invalidReason` or `errorReason`. Discovery filters by `payTo`, `scheme`, `network` and `extensions`. NEAR is no longer a chain.

### Patch Changes

- Updated dependencies [076c2f2]
  - @kite-01/sdk@3.6.0

## 0.7.0

### Minor Changes

- 3119ffa: Transfer timeline entries carry `refs`: the transactions and addresses each entry mentions, with their chain, so clients can link them.

### Patch Changes

- Updated dependencies [3119ffa]
  - @kite-01/sdk@3.5.0

## 0.6.0

### Minor Changes

- cf97721: NEAR Intents: `nearIntentsAppPaysFee` on apps, `apps.intentsChains` for the chains NEAR Intents can deliver to, and `chainId` on checkout transfers.

### Patch Changes

- Updated dependencies [cf97721]
  - @kite-01/sdk@3.4.0

## 0.5.0

### Minor Changes

- 4394113: NEAR Intents: `nearIntentsChainId` on apps, `checkout.intentsTokens` and `checkout.openIntents`, the `NearIntents` provider, and a chain `icon` the root key can set.

### Patch Changes

- Updated dependencies [4394113]
  - @kite-01/sdk@3.3.0

## 0.4.1

### Patch Changes

- 6b47450: Spec refresh: x402 resources take a URL of at most 2048 characters matching `https?`, a description of at most 2048, a service name of at most 32, up to 5 tags of 32 characters, and up to 20 accepts.
- Updated dependencies [6b47450]
  - @kite-01/sdk@3.2.1

## 0.4.0

### Minor Changes

- 4ca0335: Add x402 payment identifiers, Bazaar discovery metadata and network filtering; expose the discovery catalog in the MCP server; redirect paywall receipts to payment-link return URLs.

  Payment-link agents must now request `/pay/:id?channel=x402`; plain `/pay/:id` URLs always serve checkout.

### Patch Changes

- Updated dependencies [4ca0335]
  - @kite-01/sdk@3.2.0

## 0.3.0

### Minor Changes

- 3939ed0: `App`, `PriceFeed` and `Fee` system webhook categories, with `AppEventData` and `RecordStatus`.

### Patch Changes

- Updated dependencies [3939ed0]
  - @kite-01/sdk@3.1.0

## 0.2.0

### Minor Changes

- 26c21f1: CCTP payouts: apps take `payoutChainId` and `payoutAddress`; transfers carry `settlement`, `settlementReason` and `payout`, whose `attested` says whether Circle attested the burn; chains report `CCTPPayout`; `transfers.retryPayout` (root key) retries a failed payout. `WebhookEvent` takes the `Payout` category, with `PayoutEventData` and `PayoutStatus`, and `ChainEventData` gains `CCTPPayout`. `overview.gas` (root key) reports the operator's gas on each chain, flagging those too low to keep settling.
- 389126a: Tool schemas follow the server's new quote channel and x402 switches, and no longer carry payouts; the transfer prompt explains a transfer's channel.

### Patch Changes

- Updated dependencies [26c21f1]
- Updated dependencies [389126a]
  - @kite-01/sdk@3.0.0

## 0.1.1

### Patch Changes

- 2ecb23a: Publish through npm trusted publishing, with a provenance statement.

## 0.1.0

### Minor Changes

- 0675375: New package: a stdio MCP server that exposes every Kite API operation as a tool for AI assistants, with resources and prompts, signing each request with your API key.
