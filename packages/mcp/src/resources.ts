import { KiteError, type Kite } from "@kite-01/sdk";
import {
  ResourceTemplate,
  type McpServer,
} from "@modelcontextprotocol/sdk/server/mcp.js";

const read = async (uri: URL, request: () => Promise<{ data: unknown }>) => {
  try {
    const { data } = await request();
    const text = JSON.stringify(data);
    return {
      contents: [{ uri: uri.href, mimeType: "application/json", text }],
    };
  } catch (error) {
    if (!(error instanceof KiteError)) throw error;
    throw new Error(`${error.status} ${error.code}: ${error.message}`);
  }
};

// a key without the scope lists nothing rather than failing resources/list
const list = async <T>(
  request: () => Promise<{ data: { data: T[] } }>,
  resource: (item: T) => { uri: string; name: string; description?: string },
) => {
  try {
    const { data } = await request();
    return { resources: data.data.map(resource) };
  } catch (error) {
    if (!(error instanceof KiteError)) throw error;
    return { resources: [] };
  }
};

export const registerResources = (server: McpServer, kite: Kite) => {
  server.registerResource(
    "app",
    "kite://app",
    {
      description: "The app this key belongs to",
      mimeType: "application/json",
    },
    (uri) => read(uri, () => kite.apps.get()),
  );

  server.registerResource(
    "chains",
    "kite://chains",
    {
      description: "Chains the server takes payments on, with their tokens",
      mimeType: "application/json",
    },
    (uri) => read(uri, () => kite.chains.list()),
  );

  server.registerResource(
    "payment-link",
    new ResourceTemplate("kite://payment-links/{id}", {
      list: () =>
        list(
          () => kite.paymentLinks.list(),
          (link) => ({
            uri: `kite://payment-links/${link.id}`,
            name: link.title,
            description: link.reference ?? undefined,
          }),
        ),
    }),
    { description: "A payment link", mimeType: "application/json" },
    (uri, { id }) =>
      read(uri, () => kite.paymentLinks.get({ path: { id: String(id) } })),
  );

  server.registerResource(
    "transfer",
    new ResourceTemplate("kite://transfers/{id}", {
      list: () =>
        list(
          () => kite.transfers.list(),
          (transfer) => ({
            uri: `kite://transfers/${transfer.id}`,
            name: `Transfer ${transfer.id}`,
            description: transfer.status,
          }),
        ),
    }),
    {
      description: "A transfer, with its quote, timeline and payout",
      mimeType: "application/json",
    },
    (uri, { id }) =>
      read(uri, () => kite.transfers.get({ path: { id: String(id) } })),
  );
};
