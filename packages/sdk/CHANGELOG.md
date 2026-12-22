# @kite-01/sdk

## 3.6.5

### Patch Changes

- 2dba006: Add the optional `offer` price and currency to x402 verify and settle requests.

## 3.6.4

### Patch Changes

- 2003eea: Add `transfers.resolve` for settling or refunding a failed x402 transfer whose funds are held for manual resolution.

## 3.6.3

### Patch Changes

- 753dcee: Add the optional `exclude` network list to `x402.offers`, matching the server's scoped x402 offers.

## 3.6.2

### Patch Changes

- e82c74f: Tokens carry an optional CoinGecko id, and a chain's USD-pegged token is now optional in the spec: chains without one price their tokens in USD through CoinGecko. Regenerated the SDK and MCP schemas from the updated spec.

## 3.6.1

### Patch Changes

- f8f4a54: The spec's transfer input union includes the deprecated NEAR shape again, so transfers made before NEAR was removed validate and list instead of failing response validation. Regenerated the SDK and MCP schemas from the updated spec.

## 3.6.0

### Minor Changes

- 076c2f2: `x402.offers()` prices a resource on every network the app takes x402 on, in one call. `x402.verify()` and `x402.settle()` return refusals as results, with an `invalidReason` or `errorReason`. Discovery filters by `payTo`, `scheme`, `network` and `extensions`. NEAR is no longer a chain.

## 3.5.0

### Minor Changes

- 3119ffa: Transfer timeline entries carry `refs`: the transactions and addresses each entry mentions, with their chain, so clients can link them.

## 3.4.0

### Minor Changes

- cf97721: NEAR Intents: `nearIntentsAppPaysFee` on apps, `apps.intentsChains` for the chains NEAR Intents can deliver to, and `chainId` on checkout transfers.

## 3.3.0

### Minor Changes

- 4394113: NEAR Intents: `nearIntentsChainId` on apps, `checkout.intentsTokens` and `checkout.openIntents`, the `NearIntents` provider, and a chain `icon` the root key can set.

## 3.2.1

### Patch Changes

- 6b47450: Spec refresh: x402 resources take a URL of at most 2048 characters matching `https?`, a description of at most 2048, a service name of at most 32, up to 5 tags of 32 characters, and up to 20 accepts.

## 3.2.0

### Minor Changes

- 4ca0335: Add x402 payment identifiers, Bazaar discovery metadata and network filtering; expose the discovery catalog in the MCP server; redirect paywall receipts to payment-link return URLs.

  Payment-link agents must now request `/pay/:id?channel=x402`; plain `/pay/:id` URLs always serve checkout.

## 3.1.0

### Minor Changes

- 3939ed0: `App`, `PriceFeed` and `Fee` system webhook categories, with `AppEventData` and `RecordStatus`.

## 3.0.0

### Major Changes

- 389126a: The client covers quote channels (`checkout` or `x402`), the x402 switches on apps, chains and app chains, and system webhooks. Payouts through NEAR Intents are gone: `apps` lose `payoutAsset` and `payoutAddress`, transfers lose `payout`, and `tokens.listPayouts` is removed. `WebhookEvent` takes the `Chain` category, sent only to system webhooks (root key, no app), with `ChainEventData` and `ChainStatus` (`Live`, `Deactivated`, `Deleted`) for its payload.

### Minor Changes

- 26c21f1: CCTP payouts: apps take `payoutChainId` and `payoutAddress`; transfers carry `settlement`, `settlementReason` and `payout`, whose `attested` says whether Circle attested the burn; chains report `CCTPPayout`; `transfers.retryPayout` (root key) retries a failed payout. `WebhookEvent` takes the `Payout` category, with `PayoutEventData` and `PayoutStatus`, and `ChainEventData` gains `CCTPPayout`. `overview.gas` (root key) reports the operator's gas on each chain, flagging those too low to keep settling.

## 2.5.0

### Minor Changes

- 3672eff: `quotes.create` takes `currency` and `price` as well as an exact `amount`, and `transfers.getByPayinAddress` finds a transfer by its pay-in address.

## 2.4.0

### Minor Changes

- 9405ea7: Add `kite.checkout.reportPaid()`, which asks Kite to look for a checkout payment right away once the payer says they've sent it.

## 2.3.0

### Minor Changes

- b0c60df: Types for Gno.land: `Gno` as a chain type, the Gno transfer input (with its settlement token, minimum output and GnoSwap route), and Gno addresses (`g1…`), realm paths and GRC20 keys wherever an address is accepted. Checkout chains also carry `beta`.

## 2.2.0

### Minor Changes

- e1607e8: Types for Stellar and NEAR mainnet: `Stellar` as a chain type, Stellar addresses (`G…`, `C…`, `M…`) wherever an address is accepted, the Stellar transfer input, and `areFeesSponsored` in x402 payment requirements on Stellar.

## 2.1.0

### Minor Changes

- 587ec9c: Added support for Near & bug fixes

## 2.0.2

### Patch Changes

- 40bdf04: Configured chains from `chains.list` include their `icon`.

## 2.0.1

### Patch Changes

- 3cd1412: Updated documentation

## 2.0.0

### Major Changes

- 77475bc: Bug fixes

## 1.0.0

### Major Changes

- b9edf9f: - Remove the checkout pay operation and add the x402Offer field to generated types.
  - Support for resuable and onetime payment links

## 0.1.1

### Patch Changes

- d466d52: Stage publishing setup

## 0.1.0

### Minor Changes

- 1fbc4e3: First release: a signed, typed client for the Kite API with webhook verification, and checkout that opens over your page.
