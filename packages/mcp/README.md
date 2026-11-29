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

What the assistant can do is what the key's scopes allow: give it a key with only the scopes you want it to use.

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

| Tool                  | Calls                      | Scope               |
| --------------------- | -------------------------- | ------------------- |
| `create_payment_link` | `kite.paymentLinks.create` | `PaymentLink:Write` |
| `list_payment_links`  | `kite.paymentLinks.list`   | `PaymentLink:Read`  |
| `get_payment_link`    | `kite.paymentLinks.get`    | `PaymentLink:Read`  |
| `list_transfers`      | `kite.transfers.list`      | `Transfer:Read`     |
| `get_transfer`        | `kite.transfers.get`       | `Transfer:Read`     |
| `list_chains`         | `kite.chains.list`         | any key             |

Each returns the API's JSON. `create_payment_link` also returns the link's `url`, its `/pay/<id>` page on your Kite server, to send to the customer. `list_payment_links` takes a `reference` to find the link for one of your orders.

Their inputs are the API's own schemas, generated from Kite's OpenAPI spec. A refused call comes back as a tool error with Kite's `status`, `code` and `message`.

## License

[MIT](https://github.com/Kite-01/monorepo/blob/main/LICENSE)
