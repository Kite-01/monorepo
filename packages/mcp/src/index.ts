#!/usr/bin/env node
import { Kite, type KiteAuth } from "@kite-01/sdk";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { version } from "../package.json";
import { registerPrompts } from "./prompts";
import { registerResources } from "./resources";
import { registerTools } from "./tools";

const env = process.env;

const auth = (): KiteAuth | undefined => {
  if (env.KITE_ROOT_KEY) {
    return { rootKey: env.KITE_ROOT_KEY, appId: env.KITE_APP_ID };
  }
  if (env.KITE_API_KEY_ID && env.KITE_PRIVATE_KEY) {
    return { apiKeyId: env.KITE_API_KEY_ID, privateKey: env.KITE_PRIVATE_KEY };
  }
};

const baseUrl = env.KITE_BASE_URL;
const credentials = auth();
if (!baseUrl || !credentials) {
  console.error(
    "Set KITE_BASE_URL, and KITE_API_KEY_ID with KITE_PRIVATE_KEY or KITE_ROOT_KEY",
  );
  process.exit(1);
}

const server = new McpServer({ name: "kite", version });
const kite = new Kite({ baseUrl, auth: credentials });
registerTools(server, kite, baseUrl);
registerResources(server, kite);
registerPrompts(server);
await server.connect(new StdioServerTransport());
