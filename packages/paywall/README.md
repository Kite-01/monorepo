# @kite-01/paywall

The page a browser gets with an [x402](https://x402.org) `402 Payment Required`. It lists the chains in the 402's `accepts`, connects a wallet for the one the payer picks, signs the payment and requests the page again with it. Whatever the URL then answers replaces the paywall, as if it had been free: a page, text, an image or a file.

Agents and other x402 clients still get the JSON 402 from the same URL, so one route serves both.

```sh
npm install @kite-01/paywall
```

## With `@kite-01/x402`

Pass it as the middleware's `paywall`. The middleware fills in the price and each chain's name, icon and token from your Kite app:

```ts
import { x402 } from "@kite-01/x402/hono";
import { paywall } from "@kite-01/paywall";

app.get(
  "/article",
  x402({
    baseUrl: "https://pay.example.com",
    price: 0.01,
    currency: "USD",
    auth: { apiKeyId, privateKey },
    paywall: paywall({ appName: "My blog" }),
  }),
  (c) => c.html(article),
);
```

A request is from a browser when it accepts `text/html` and its user agent says `Mozilla`, as `@x402/core` decides.

## With `@x402/core`

`paywall()` returns the same `generateHtml(paymentRequired, config)` provider `@x402/core`'s HTTP servers take, so it also works with other facilitators: register it with `httpServer.registerPaywallProvider(paywall())`, or pass it where your framework's x402 middleware takes a paywall.

## Chains

The payer picks from the chains in `accepts` that a browser wallet can pay on:

| Networks    | Wallets                                                                                                                                           | Signs                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `eip155:*`  | [RainbowKit](https://rainbowkit.com), as Kite's checkout sets it up: installed wallets (MetaMask, Rabby…), any browser wallet and Coinbase Wallet | An EIP-3009 `transferWithAuthorization` |
| `stellar:*` | [Stellar Wallets Kit](https://stellarwalletskit.dev): Freighter, xBull, Hana, Albedo and more                                                     | A Soroban auth entry; Kite pays the fee |
| `gno:*`     | [Adena](https://www.adena.app)                                                                                                                    | A bank send of `ugnot`, not broadcast   |

Every chain of a supported kind works without changes to this package. NEAR isn't listed yet: its x402 payments are delegate actions, and the NEAR wallets in Wallet Selector don't sign those with a full-access key. Agents still pay on NEAR. When no chain in `accepts` can be paid from a browser, the page says so.

Each kind of chain is a separate chunk of the page's script, loaded when the payer picks one of its chains.

## Options

```ts
paywall({
  appName: "My blog",
  appLogo: "https://example.com/logo.png",
  testnet: true,
  rpcUrls: { "stellar:pubnet": "https://rpc.example.com" },
  scriptUrl: "/paywall/paywall.js",
});
```

- `appName`, `appLogo`: shown at the top of the page, and to wallets that ask.
- `testnet`: shows a testnet badge. Without it, the badge follows the networks.
- `rpcUrls`: a browser RPC per CAIP-2 network. Stellar mainnet defaults to `https://mainnet.sorobanrpc.com`; testnet to Stellar's public RPC. EVM wallets use their own. A URL here is in the page, so use one that's safe to expose.
- `networks`: names, icons and tokens by network, over the ones the middleware sends.
- `price`, `currency`: shown above the chains. The middleware sends the route's.
- `scriptUrl`: where the browser loads the page's script. It defaults to this version on jsDelivr. To serve it yourself, serve this package's `dist/browser/` folder and point `scriptUrl` at its `paywall.js`.

## Look

The page is one card in the middle of the screen, in the style of Kite's checkout (the `/pay` page on a Kite server): "How would you like to pay?" with a row per chain, then a review with the wallet, the network and the amount, and a Pay button. "Powered by Kite" sits under the card, and a black bar across the top marks a testnet. Its fonts (DM Sans and Bricolage Grotesque) ship next to its script.

## Content Security Policy

The page has one inline JSON `<script>` (not executed) and an inline `<style>`, and loads its module, fonts and RainbowKit's stylesheet from `scriptUrl`'s folder. Allow that origin in `script-src`, `style-src` and `font-src`, `'unsafe-inline'` in `style-src`, wallet and chain icons in `img-src`, and the RPCs above and your own origin in `connect-src`.

## License

[MIT](../../LICENSE)
