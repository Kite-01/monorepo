---
"@kite-01/sdk": patch
"@kite-01/mcp": patch
---

Tokens carry an optional CoinGecko id, and a chain's USD-pegged token is now optional in the spec: chains without one price their tokens in USD through CoinGecko. Regenerated the SDK and MCP schemas from the updated spec.
