# @kite-01/mcp

[MCP](https://modelcontextprotocol.io) server for a [Kite](https://github.com/Kite-01/server) server. It runs on your machine over stdio, holds your API key and signs every request with [`@kite-01/sdk`](../sdk), so an assistant such as Claude can create and look up payment links without the key leaving your machine.

```sh
npx @kite-01/mcp
```

Needs Node 20+.

## Configure

| Variable           | Value                                               |
| ------------------ | --------------------------------------------------- |
| `KITE_BASE_URL`    | Your Kite server, such as `https://pay.example.com` |
| `KITE_API_KEY_ID`  | An API key's id                                     |
| `KITE_PRIVATE_KEY` | That key's Ed25519 private key                      |
| `KITE_ROOT_KEY`    | Instead of an API key: the server's root key        |
| `KITE_APP_ID`      | Optional, with `KITE_ROOT_KEY`: act as this app     |

### Claude Desktop

Add the server to `claude_desktop_config.json` (Settings → Developer → Edit Config):

```json
{
  "mcpServers": {
    "kite": {
      "command": "npx",
      "args": ["-y", "@kite-01/mcp"],
      "env": {
        "KITE_BASE_URL": "https://pay.example.com",
        "KITE_API_KEY_ID": "<api key id>",
        "KITE_PRIVATE_KEY": "<private key>"
      }
    }
  }
}
```

### Claude Code

```sh
claude mcp add kite \
  -e KITE_BASE_URL=https://pay.example.com \
  -e KITE_API_KEY_ID=<api key id> \
  -e KITE_PRIVATE_KEY=<private key> \
  -- npx -y @kite-01/mcp
```

Or, to share it with a project, the same block as above under `mcpServers` in `.mcp.json`, with the keys read from your shell: `"KITE_PRIVATE_KEY": "${KITE_PRIVATE_KEY}"`.

## Tools

Every operation in the Kite API is a tool, named after its SDK method in snake case: `kite.paymentLinks.create` is `payment_links_create`, `kite.transfers.refund` is `transfers_refund`, and so on for apps, API keys, chains, tokens, customers, fees, quotes, transfers, webhooks, x402 and the rest. The [API reference](https://docs.usekite.tech/api-reference) lists them all.

Each tool takes what its SDK method takes, `{ path, query, body }`, and returns the API's JSON, both as text and as `structuredContent`. Inputs and outputs are checked against the API's own schemas, generated from Kite's OpenAPI spec, and each tool publishes its output schema so the assistant knows the shape of the answer before calling it. `payment_links_create` also returns the link's `url`, its `/pay/<id>` page on your Kite server, to send to the customer.

Read-only tools are marked as such and deletes as destructive, so clients that ask before running a tool can tell them apart. A refused call comes back as a tool error with Kite's `status`, `code` and `message`.

The key's scopes are the only limit on what the assistant can do: with the root key it can do anything, including refunds, deleting apps and creating API keys. Give it an API key with only the scopes you're happy for it to use, such as `PaymentLink:Read` and `Transfer:Read` to look around.

## Resources

Data you can attach to a conversation from your client's menu, as JSON, without the assistant calling a tool:

| Resource                    | What it is                                       |
| --------------------------- | ------------------------------------------------ |
| `kite://app`                | The app the key belongs to                       |
| `kite://chains`             | Chains the server takes payments on, with tokens |
| `kite://payment-links/{id}` | A payment link; the latest are listed by title   |
| `kite://transfers/{id}`     | A transfer, with its quote, timeline and payout  |

Payment links and transfers the key can't see are left out of the list.

## Prompts

Ready-made requests you pick from your client's menu and fill in:

| Prompt                | Asks                                                                |
| --------------------- | ------------------------------------------------------------------- |
| `create_payment_link` | Create a link from a title, amount, currency and optional reference |
| `explain_transfer`    | Explain where a transfer is, and why it failed if it did            |
| `find_order`          | Find the payment link and transfers for one of your order ids       |

## License

[MIT](https://github.com/Kite-01/monorepo/blob/main/LICENSE)
