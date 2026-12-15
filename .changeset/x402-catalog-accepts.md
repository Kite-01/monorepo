---
"@kite-01/x402": patch
---

Keep Kite's `extra.kite` paywall data out of verify and settle requests: the facilitator client now removes it from both the payment requirements and the payload's accepted requirement. Route network scopes are sent to Kite when offers are requested instead, so routes with different scopes keep separate offers.
