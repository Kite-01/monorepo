import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

const ask = (text: string) => {
  return {
    messages: [
      {
        role: "user" as const,
        content: {
          type: "text" as const,
          text,
        },
      },
    ],
  };
};

export const registerPrompts = (server: McpServer) => {
  server.registerPrompt(
    "create_payment_link",
    {
      title: "Create a payment link",
      description: "Create a payment link for an order and get its pay URL",
      argsSchema: {
        title: z.string().describe("What the customer pays for"),
        amount: z.string().describe("Such as 49 or 12.50"),
        currency: z.string().describe("Such as USD or EUR"),
        reference: z.string().optional().describe("Your order id"),
      },
    },
    ({ title, amount, currency, reference }) => {
      return ask(
        `Create a Kite payment link titled "${title}" for ${amount} ${currency}` +
          (reference ? ` with reference "${reference}"` : "") +
          ` using payment_links_create. If the currency might not be supported, check payment_links_list_currencies first. Reply with the link's url, the page to send the customer to.`,
      );
    },
  );

  server.registerPrompt(
    "explain_transfer",
    {
      title: "Explain a transfer",
      description: "Where a transfer is, and why it failed if it did",
      argsSchema: {
        id: z.string().describe("The transfer id"),
      },
    },
    ({ id }) => {
      return ask(
        `Get Kite transfer ${id} with transfers_get and explain it in plain words: its status, what happened step by step from its timeline, what was quoted and on which channel (checkout or x402), and whether it was paid out or refunded, or settled to the app's own address below the payout minimum. If it failed or was cancelled, say why and what can be done next.`,
      );
    },
  );

  server.registerPrompt(
    "find_order",
    {
      title: "Find an order",
      description: "Find the payment link and transfers for one of your orders",
      argsSchema: {
        reference: z.string().describe("Your order id"),
      },
    },
    ({ reference }) => {
      return ask(
        `Find what Kite has for order "${reference}": the payment link with payment_links_list and query.reference, and its transfers with transfers_list and query.q. Say whether the order has been paid, and how much and on which chain.`,
      );
    },
  );
};
