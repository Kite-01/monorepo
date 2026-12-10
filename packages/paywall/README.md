# @kite-01/paywall

The page a browser gets with an [x402](https://x402.org) `402 Payment Required`. It lists the chains in the 402's `accepts`, connects a wallet for the one the payer picks, signs the payment and requests the page again with it. What the URL then answers is shown as x402's own paywall shows it: an HTML page replaces the paywall at the same address (its scripts don't run), and anything else (JSON, text, an image, a file) opens in the browser unchanged, with its own content type. x402 clients get the response straight from the server, as always.

Agents and other x402 clients still get the JSON 402 from the same URL, so one route serves both.

Upgrading from 0.x? `paymentComplete()` and the `./wallets` export are gone, and NEAR is no longer a chain the page pays on. `paywall()` still works.

```sh
npm install @kite-01/paywall
```

## With x402's middleware

Build it as you would `@x402/paywall`, and pass it as the middleware's paywall:

```ts
import { createPaywall, kiteEvm, kiteStellar } from "@kite-01/paywall";
import { kiteAccepts, kiteResourceServer } from "@kite-01/x402";
import { paymentMiddleware } from "@x402/express";

const paywall = createPaywall()
  .withNetwork(kiteEvm)
  .withNetwork(kiteStellar)
  .withConfig({ appName: "My blog" })
  .build();

app.use(paymentMiddleware(routes, server, undefined, paywall));
```

- `withNetwork(kiteEvm)`, `withNetwork(kiteStellar)` and `withNetwork(kiteGno)` choose the chains the page pays on. Without any, it pays on all of them.
- `withConfig()` takes x402's `PaywallConfig`. `appName` is the name wallets show when the payer connects; the page itself names the merchant by its own address, so no config can make it pose as another site, and `appLogo` isn't shown.
- `paywall()` is `createPaywall().build()`.

The headline price and each chain's name, icon and token come from the offers' `extra.kite`, which [`@kite-01/x402`](../x402) adds. With other facilitators, pass them in the config: `price`, `currency` and `networks`, by CAIP-2 id. The provider has the same `generateHtml(paymentRequired, config)` shape as `@x402/core`'s, so `httpServer.registerPaywallProvider(paywall)` works too.

A request is from a browser when it accepts `text/html` and its user agent says `Mozilla`, as `@x402/core` decides.

On top of x402's own paywall, the page lets the payer pick any chain in `accepts`, pays on Stellar and Gno.land as well as EVM, and keeps polling while Kite answers `settlement_pending`, resuming after a reload from `sessionStorage`.

## Chains

The payer picks from the chains in `accepts` that a browser wallet can pay on:

| Networks    | Wallets                                                                                                                                           | Signs                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `eip155:*`  | [RainbowKit](https://rainbowkit.com), as Kite's checkout sets it up: installed wallets (MetaMask, Rabby…), any browser wallet and Coinbase Wallet | An EIP-3009 `transferWithAuthorization` |
| `stellar:*` | [Stellar Wallets Kit](https://stellarwalletskit.dev): Freighter, xBull, Hana, Albedo and more                                                     | A Soroban auth entry; Kite pays the fee |
| `gno:*`     | [Adena](https://www.adena.app)                                                                                                                    | A bank send of `ugnot`, not broadcast   |

Every chain of a supported kind works without changes to this package. Each kind of chain is a separate chunk of the page's script, loaded when the payer picks one of its chains.

For EVM token balances, the paywall uses the network's configured `rpcUrls` in order. If none are configured, it uses viem's public RPC for that chain.

## Serving the script yourself

The page loads its script rather than inlining it as x402's own paywall does, so that browsers cache it and a Content Security Policy can name it. It loads its script, fonts and RainbowKit's stylesheet from this version of the package on jsDelivr. If your Content Security Policy only allows scripts from your own origin, serve this package's `dist/browser/` folder yourself and point `scriptUrl` at its `paywall.js`:

```ts
createPaywall({ scriptUrl: "/paywall/paywall.js" }).build();
```

Otherwise there's nothing to set.

## Content Security Policy

The page has one inline JSON `<script>` (not executed) and an inline `<style>`, and loads its module, fonts and RainbowKit's stylesheet from `scriptUrl`'s folder. Allow that origin in `script-src`, `style-src` and `font-src`, `'unsafe-inline'` in `style-src`, wallet and chain icons in `img-src`, and the public RPCs in the network config and your own origin in `connect-src`.

## License

[MIT](../../LICENSE)
