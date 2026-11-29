import { vi, type Mock } from "vitest";
import type { Kite } from "@kite-01/sdk";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export const id = "5f0e7c5e-8f4c-4a8e-9a39-3d0f3c0b6a11";

export const link = {
  id,
  appId: id,
  title: "Pro plan",
  currency: "USD",
  amount: "49",
  usage: "OneTime",
  lineItems: null,
  reference: "order-1",
  meta: null,
  returnUrl: null,
  createdAt: "2026-11-29T12:00:00.000Z",
  updatedAt: "2026-11-29T12:00:00.000Z",
};

export const page = { data: [link], page: 1, pageSize: 20, total: 1 };

/** The stubbed SDK methods called so far, by operation id such as "paymentLinks.get". */
export const calls: Record<string, Mock> = {};

export const method = (operationId: string) => {
  return (calls[operationId] ??= vi.fn());
};

export const kite = new Proxy(
  {},
  {
    get: (_, group: string) =>
      new Proxy(
        {},
        { get: (_, action: string) => method(`${group}.${action}`) },
      ),
  },
) as Kite;

export const connect = async (register: (server: McpServer) => void) => {
  for (const key of Object.keys(calls)) delete calls[key];

  const server = new McpServer({ name: "kite", version: "0.0.0" });
  register(server);

  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0.0.0" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return client;
};
