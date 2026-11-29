---
"@kite-01/x402": patch
---

Tie each offer to its route's price and currency through the quote's `meta`, not its `reference`: Kite keeps quote references unique per app, so every offer after the first was refused with a 409.
