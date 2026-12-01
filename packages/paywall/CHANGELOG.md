# @kite-01/paywall

## 0.2.0

### Minor Changes

- 2a9342f: Add `@kite-01/paywall/wallets`: `evmWallet`, `stellarWallet`, `gnoWallet` and `submit`, what the paywall pays with, for a page of your own such as Kite's checkout. The paywall lists chains alphabetically with smaller icons, shows the wallet's icon and a formatted balance, waits for the balance before Pay, and keeps Back visible (disabled) while paying.

## 0.1.1

### Patch Changes

- First release through the Release workflow, with npm trusted publishing. No code changes from 0.1.0.

## 0.1.0

### Minor Changes

- 110e975: New package: the page a browser gets with an x402 402, styled like Kite's checkout. It lists the chains in `accepts`, connects a wallet for the one picked (RainbowKit on EVM chains, Stellar Wallets Kit on Stellar, Adena on Gno.land), pays, and replaces itself with what was paid for.
