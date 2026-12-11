---
"@kite-01/sdk": patch
"@kite-01/mcp": patch
---

The spec's transfer input union includes the deprecated NEAR shape again, so transfers made before NEAR was removed validate and list instead of failing response validation. Regenerated the SDK and MCP schemas from the updated spec.
