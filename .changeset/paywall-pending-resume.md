---
"@kite-01/paywall": patch
---

`paymentComplete()` skips fields that aren't available instead of rendering empty rows. `submit()` reports the encoded signature through its new `onSignature` option and the new `submitSignature()` resends a stored one, and the browser paywall keeps a settling payment's signature in the tab's session storage so reloading the page resumes settling it instead of offering to pay again.
