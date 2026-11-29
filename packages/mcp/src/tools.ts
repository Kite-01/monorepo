import { KiteError, type Kite } from "@kite-01/sdk";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  zPaymentLinksCreateBody,
  zPaymentLinksGetPath,
  zPaymentLinksListQuery,
  zTransfersGetPath,
  zTransfersListQuery,
} from "./gen/zod.gen";

const json = (data: unknown) => {
  return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
};

const call = async (request: () => Promise<unknown>) => {
  try {
    return json(await request());
  } catch (error) {
    if (!(error instanceof KiteError)) throw error;
    const { status, code, message } = error;
    return { ...json({ status, code, message }), isError: true };
  }
};

export const registerTools = (
  server: McpServer,
  kite: Kite,
  baseUrl: string,
) => {
  server.registerTool(
    "create_payment_link",
    {
      description: "Create a payment link. Returns the link and its pay URL.",
      inputSchema: zPaymentLinksCreateBody.pick({
        title: true,
        currency: true,
        amount: true,
        reference: true,
        meta: true,
        lineItems: true,
      }),
    },
    (body) =>
      call(async () => {
        const { data } = await kite.paymentLinks.create({ body });
        return { ...data, url: new URL(`/pay/${data.id}`, baseUrl).href };
      }),
  );

  server.registerTool(
    "list_payment_links",
    {
      description: "List payment links, optionally by reference.",
      inputSchema: zPaymentLinksListQuery,
    },
    (query) => call(async () => (await kite.paymentLinks.list({ query })).data),
  );

  server.registerTool(
    "get_payment_link",
    { description: "Get a payment link.", inputSchema: zPaymentLinksGetPath },
    (path) => call(async () => (await kite.paymentLinks.get({ path })).data),
  );

  server.registerTool(
    "list_transfers",
    {
      description: "List transfers, optionally by status.",
      inputSchema: zTransfersListQuery,
    },
    (query) => call(async () => (await kite.transfers.list({ query })).data),
  );

  server.registerTool(
    "get_transfer",
    { description: "Get a transfer.", inputSchema: zTransfersGetPath },
    (path) => call(async () => (await kite.transfers.get({ path })).data),
  );

  server.registerTool(
    "list_chains",
    { description: "List the chains Kite accepts payments on." },
    () => call(async () => (await kite.chains.list()).data),
  );
};
