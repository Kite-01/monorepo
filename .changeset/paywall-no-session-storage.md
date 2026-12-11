---
"@kite-01/paywall": minor
---

Stop persisting a pending payment in `sessionStorage`; a reload starts a fresh payment, the retry horizon matches Kite's settled-payment window, and the settling toast is gone.
