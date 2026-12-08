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

## Payment-complete page

`paymentComplete()` renders the matching standalone completion page after settlement. It shows the token amount and quoted price, payment title, network, payer and transaction. Explorer links, network icons and an optional five-second return action are supplied by the integrator:

```ts
import { paymentComplete } from "@kite-01/paywall";

const html = paymentComplete({
  title: "The page pays for itself",
  amount: "0.001 USDC",
  quote: "$0.001",
  network: {
    name: "Base",
    icon: "https://example.com/base.svg",
  },
  payer: {
    address: "0x...",
    explorerUrl: "https://basescan.org/address/0x...",
  },
  transaction: {
    hash: "0x...",
    explorerUrl: "https://basescan.org/tx/0x...",
  },
  returnUrl: "https://shop.example/thanks",
});
```

The function returns a complete HTML document. Serve it as an HTML response, or replace a browser document with it after payment. Without `returnUrl`, the page has no continue button or automatic redirect.

## With `@x402/core`

`paywall()` returns the same `generateHtml(paymentRequired, config)` provider `@x402/core`'s HTTP servers take, so it also works with other facilitators: register it with `httpServer.registerPaywallProvider(paywall())`, or pass it where your framework's x402 middleware takes a paywall.

## Chains

The payer picks from the chains in `accepts` that a browser wallet can pay on:

| Networks    | Wallets                                                                                                                                           | Signs                                        |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `eip155:*`  | [RainbowKit](https://rainbowkit.com), as Kite's checkout sets it up: installed wallets (MetaMask, Rabby…), any browser wallet and Coinbase Wallet | An EIP-3009 `transferWithAuthorization`      |
| `stellar:*` | [Stellar Wallets Kit](https://stellarwalletskit.dev): Freighter, xBull, Hana, Albedo and more                                                     | A Soroban auth entry; Kite pays the fee      |
| `gno:*`     | [Adena](https://www.adena.app)                                                                                                                    | A bank send of `ugnot`, not broadcast        |
| `near:*`    | [near-connect](https://github.com/fastnear/near-connect), offering only wallets that sign delegate actions, such as Meteor                        | A delegated `ft_transfer`; Kite pays the gas |

Every chain of a supported kind works without changes to this package. Each kind of chain is a separate chunk of the page's script, loaded when the payer picks one of its chains.

For EVM token balances, the paywall uses the network's configured `rpcUrls` in order. If none are configured, it uses viem's public RPC for that chain.

## Paying from your own page

`@kite-01/paywall/wallets` is what the paywall pays with, without its page: for a checkout of your own, such as Kite's. Connect the wallet however your page does, wrap it, and send the payment with `submit`:

```ts
import {
  evmWallet,
  stellarWallet,
  gnoWallet,
  nearWallet,
  submit,
} from "@kite-01/paywall/wallets";

const wallet = evmWallet({ name: "MetaMask", address, provider, chains }); // viem chains it may pay on
// or stellarWallet({ name, address, signAuthEntry }), gnoWallet({ adena, address }) or nearWallet({ name, address, signer })

const requirements = paymentRequired.accepts[0];
const balance = await wallet.balance(requirements); // base units, or null
const payload = await wallet.pay(requirements);

const result = await submit({
  url,
  required: paymentRequired,
  accepted: requirements,
  payload,
});
// result.kind: "paid", "refused", "pending" or "failed"
```

It imports `viem`, `@x402/evm`, `@stellar/stellar-sdk` and `@x402/stellar` rather than bundling them, so install those alongside it.

## Serving the script yourself

The page loads its script, fonts and RainbowKit's stylesheet from this version of the package on jsDelivr. If your Content Security Policy only allows scripts from your own origin, serve this package's `dist/browser/` folder yourself and point `scriptUrl` at its `paywall.js`:

```ts
paywall({ scriptUrl: "/paywall/paywall.js" });
```

Otherwise there's nothing to set.

## Content Security Policy

The page has one inline JSON `<script>` (not executed) and an inline `<style>`, and loads its module, fonts and RainbowKit's stylesheet from `scriptUrl`'s folder. Allow that origin in `script-src`, `style-src` and `font-src`, `'unsafe-inline'` in `style-src`, wallet and chain icons in `img-src`, and the public RPCs in the network config and your own origin in `connect-src`. For NEAR, near-connect also loads its wallet list from `raw.githubusercontent.com` and opens the chosen wallet in a frame.

## License

[MIT](../../LICENSE)
