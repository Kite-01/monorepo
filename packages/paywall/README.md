# @kite-01/paywall

The page a browser gets with an [x402](https://x402.org) `402 Payment Required`. It lists the chains in the 402's `accepts`, connects a wallet for the one the payer picks, signs the payment and requests the page again with it. What the URL then answers is shown exactly as it came, as if it had been free: an HTML page replaces the paywall at the same address, and anything else (JSON, text, an image, a file) goes to the browser unchanged, with its own content type. x402 clients get the response straight from the server, as always.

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
    paywall: paywall(),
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

## Who the page says is paid

The page names the merchant by its own address, the host the browser shows, such as `blog.example.com`, and tells wallets the same when they connect. There's no setting for a name or logo, so nobody can make the page pose as another brand: what it shows is what the address bar shows.

## RPCs

The page reads balances and, on Stellar, builds the payment through public RPCs: viem's for each EVM chain, and Stellar's public RPCs (`https://soroban-testnet.stellar.org` and `https://mainnet.sorobanrpc.com`). Anything in the page is public, so there's no setting for your own RPC and no key to leak.

## Serving the script yourself

The page loads its script, fonts and RainbowKit's stylesheet from this version of the package on jsDelivr. If your Content Security Policy only allows scripts from your own origin, serve this package's `dist/browser/` folder yourself and point `scriptUrl` at its `paywall.js`:

```ts
paywall({ scriptUrl: "/paywall/paywall.js" });
```

Otherwise there's nothing to set.

## Look

The page is one card in the middle of the screen, in the style of Kite's checkout (the `/pay` page on a Kite server). It says "Payment required" and "Access to protected content. To access this content, please pay $0.01.", with the route's `description` in place of "Access to protected content" when there is one. Under "How would you like to pay?" are a search box and, when the chains are of more than one kind, a filter beside it whose dropdown narrows them to one or more kinds (EVM, Stellar, Gno.land), then the chains by name. When nothing matches, it says what didn't and offers a few chains to pay on instead. Picking a chain connects a wallet and shows a review: the wallet, the network, its balance in the token it would pay with, the amount, and Pay. "Powered by Kite" sits under the card. Its fonts (DM Sans and Bricolage Grotesque) ship next to its script.

## Content Security Policy

The page has one inline JSON `<script>` (not executed) and an inline `<style>`, and loads its module, fonts and RainbowKit's stylesheet from `scriptUrl`'s folder. Allow that origin in `script-src`, `style-src` and `font-src`, `'unsafe-inline'` in `style-src`, wallet and chain icons in `img-src`, and the public RPCs above and your own origin in `connect-src`.

## License

[MIT](../../LICENSE)
