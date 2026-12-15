# @kite-01/paywall

## 2.0.1

### Patch Changes

- 753dcee: Add an eye button beside the wallet balance on the review step so a payer can hide it from onlookers; the eye-off icon marks the hidden state.
- 753dcee: Pay offers from other facilitators too: when an offer has no `extra.kite`, the page reads the EVM chain name and the token's symbol and decimals from the chain, and fills in Stellar and Gno amounts from their standard assets.
- 753dcee: The paywall page's title, description and Open Graph tags now describe the resource and its price instead of always saying "Payment Required".

## 2.0.0

### Major Changes

- f2ffed9: Updated exports and documentation

## 1.1.1

### Patch Changes

- e82c74f: The "Powered by Kite" row now uses the new Kite mark: a line-drawn kite.

## 1.1.0

### Minor Changes

- 960396f: Stop persisting a pending payment in `sessionStorage`; a reload starts a fresh payment, the retry horizon matches Kite's settled-payment window, and the settling toast is gone.

## 1.0.0

### Major Changes

- 5256e8e: Built like `@x402/paywall`: `createPaywall().withNetwork(kiteEvm).withConfig({ appName }).build()`, with `paywall()` kept as `createPaywall().build()`. It takes x402's `PaywallConfig`, using `appName` as the name wallets show, and reads the price and each chain's display from the offers' `extra.kite`. A paid HTML page now replaces the paywall through `innerHTML`, as x402's own paywall does.

  Removed: `paymentComplete()`, the `./wallets` export, the redirect to a receipt's `returnUrl`, and NEAR.

## 0.4.7

### Patch Changes

- 6ab0afb: When the chain's public RPCs can't be reached from the browser, as with Arc testnet, read the token balance through the connected wallet instead.

## 0.4.6

### Patch Changes

- 4d5a898: The Pay button shows only a spinner while the payment is in flight, and a toast announcing that the payment is settling appears once it reaches the waiting stage. A payment that is still settling keeps polling on the review screen instead of bouncing back to the chain list with an error. Reloading also resumes it from session storage.

## 0.4.5

### Patch Changes

- 5845a53: `paymentComplete()` skips fields that aren't available instead of rendering empty rows. `submit()` reports the encoded signature through its new `onSignature` option and the new `submitSignature()` resends a stored one, and the browser paywall keeps a settling payment's signature in the tab's session storage so reloading the page resumes settling it instead of offering to pay again.

## 0.4.4

### Patch Changes

- Export a reusable payment-complete page that matches the paywall design.

## 0.4.3

### Patch Changes

- 8ecd87a: Use chain public RPC URLs for paywall token balances

## 0.4.2

### Patch Changes

- ef220ca: Add a payment identifier to browser paywall submissions when the resource advertises support.

## 0.4.1

### Patch Changes

- 4ca0335: Add x402 payment identifiers, Bazaar discovery metadata and network filtering; expose the discovery catalog in the MCP server; redirect paywall receipts to payment-link return URLs.

  Payment-link agents must now request `/pay/:id?channel=x402`; plain `/pay/:id` URLs always serve checkout.

## 0.4.0

### Minor Changes

- 6168e68: Pay on NEAR from wallets that sign delegate actions, such as Meteor, and `nearWallet` in `@kite-01/paywall/wallets`.

## 0.3.0

### Minor Changes

- fa54982: `evmWallet` takes the `chains` it may pay on, as viem chains, instead of looking them up in viem's chain list. `@kite-01/paywall/wallets` no longer imports `viem/chains`, which kept the whole list in the bundle of any app that also imports it, such as one using RainbowKit.

### Patch Changes

- 6bc2acb: The review shows a wallet without an icon by its name alone, instead of a placeholder tile.

## 0.2.0

### Minor Changes

- 2a9342f: Add `@kite-01/paywall/wallets`: `evmWallet`, `stellarWallet`, `gnoWallet` and `submit`, what the paywall pays with, for a page of your own such as Kite's checkout. The paywall lists chains alphabetically with smaller icons, shows the wallet's icon and a formatted balance, waits for the balance before Pay, and keeps Back visible (disabled) while paying.

## 0.1.1

### Patch Changes

- First release through the Release workflow, with npm trusted publishing. No code changes from 0.1.0.

## 0.1.0

### Minor Changes

- 110e975: New package: the page a browser gets with an x402 402, styled like Kite's checkout. It lists the chains in `accepts`, connects a wallet for the one picked (RainbowKit on EVM chains, Stellar Wallets Kit on Stellar, Adena on Gno.land), pays, and replaces itself with what was paid for.
