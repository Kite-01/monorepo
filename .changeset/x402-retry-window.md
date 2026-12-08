---
"@kite-01/x402": patch
---

A retry with a payment id is let through only for the same signed payment, confirmed by Kite, within 5 minutes of it settling. Before, any request with the id and payment address of a settled payment was let through, at any time.
