---
"@kite-01/paywall": minor
---

`evmWallet` takes the `chains` it may pay on, as viem chains, instead of looking them up in viem's chain list. `@kite-01/paywall/wallets` no longer imports `viem/chains`, which kept the whole list in the bundle of any app that also imports it, such as one using RainbowKit.
