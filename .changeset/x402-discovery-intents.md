---
"@kite-01/sdk": minor
"@kite-01/x402": minor
"@kite-01/mcp": minor
"@kite-01/paywall": patch
---

Add x402 payment identifiers, Bazaar discovery metadata and network filtering; expose the discovery catalog in the MCP server; redirect paywall receipts to payment-link return URLs.

Payment-link agents must now request `/pay/:id?channel=x402`; plain `/pay/:id` URLs always serve checkout.
