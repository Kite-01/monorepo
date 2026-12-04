---
"@kite-01/x402": minor
---

Offers are opened from x402 quotes (`channel: "x402"`), which Kite now requires at `/x402/pay`. This needs a Kite server with quote channels; an older server may reject the `channel` field. When Kite refuses x402 for the app or a chain, its reason ("x402 isn't enabled for this app", "This app doesn't accept x402 on Base") reaches the warning and the 402 challenge.
