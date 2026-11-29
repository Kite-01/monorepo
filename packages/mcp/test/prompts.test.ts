import { beforeEach, describe, expect, it } from "vitest";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { registerPrompts } from "../src/prompts";
import { connect, id } from "./stub";

let client: Client;

beforeEach(async () => {
  client = await connect(registerPrompts);
});

const text = async (name: string, args: Record<string, string>) => {
  const { messages } = await client.getPrompt({ name, arguments: args });
  return (messages[0]!.content as { text: string }).text;
};

describe("prompts", () => {
  it("lists every prompt with its arguments", async () => {
    const { prompts } = await client.listPrompts();

    expect(
      prompts.map(({ name, arguments: args }) => [
        name,
        args!.map((arg) => `${arg.name}${arg.required ? "" : "?"}`),
      ]),
    ).toEqual([
      ["create_payment_link", ["title", "amount", "currency", "reference?"]],
      ["explain_transfer", ["id"]],
      ["find_order", ["reference"]],
    ]);
  });

  it("asks for a payment link, with the reference only when given", async () => {
    const args = { title: "Pro plan", amount: "49", currency: "USD" };

    expect(await text("create_payment_link", args)).toContain(
      'titled "Pro plan" for 49 USD using payment_links_create',
    );
    expect(
      await text("create_payment_link", { ...args, reference: "order-1" }),
    ).toContain('for 49 USD with reference "order-1"');
  });

  it("names the transfer and the order to look up", async () => {
    expect(await text("explain_transfer", { id })).toContain(
      `Get Kite transfer ${id} with transfers_get`,
    );
    expect(await text("find_order", { reference: "order-1" })).toContain(
      'order "order-1"',
    );
  });
});
