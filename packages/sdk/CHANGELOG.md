# @kite-01/sdk

## 2.5.0

### Minor Changes

- 3672eff: `quotes.create` takes `currency` and `price` as well as an exact `amount`, and `transfers.getByPayinAddress` finds a transfer by its pay-in address.

## 2.4.0

### Minor Changes

- 9405ea7: Add `kite.checkout.reportPaid()`, which asks Kite to look for a checkout payment right away once the payer says they've sent it.

## 2.3.0

### Minor Changes

- b0c60df: Types for Gno.land: `Gno` as a chain type, the Gno transfer input (with its settlement token, minimum output and GnoSwap route), and Gno addresses (`g1…`), realm paths and GRC20 keys wherever an address is accepted. Checkout chains also carry `beta`.

## 2.2.0

### Minor Changes

- e1607e8: Types for Stellar and NEAR mainnet: `Stellar` as a chain type, Stellar addresses (`G…`, `C…`, `M…`) wherever an address is accepted, the Stellar transfer input, and `areFeesSponsored` in x402 payment requirements on Stellar.

## 2.1.0

### Minor Changes

- 587ec9c: Added support for Near & bug fixes

## 2.0.2

### Patch Changes

- 40bdf04: Configured chains from `chains.list` include their `icon`.

## 2.0.1

### Patch Changes

- 3cd1412: Updated documentation

## 2.0.0

### Major Changes

- 77475bc: Bug fixes

## 1.0.0

### Major Changes

- b9edf9f: - Remove the checkout pay operation and add the x402Offer field to generated types.
  - Support for resuable and onetime payment links

## 0.1.1

### Patch Changes

- d466d52: Stage publishing setup

## 0.1.0

### Minor Changes

- 1fbc4e3: First release: a signed, typed client for the Kite API with webhook verification, and checkout that opens over your page.
