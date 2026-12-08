---
"@kite-01/paywall": patch
---

The Pay button shows only a spinner while the payment is in flight, and a toast announcing that the payment is settling appears once it reaches the waiting stage. A payment that is still settling keeps polling on the review screen instead of bouncing back to the chain list with an error. Reloading also resumes it from session storage.
