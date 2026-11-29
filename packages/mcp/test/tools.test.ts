import { beforeEach, describe, expect, it } from "vitest";
import { Kite, KiteError } from "@kite-01/sdk";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { operations, registerTools } from "../src/tools";
import { calls, connect, id, kite, link, method, page } from "./stub";

let client: Client;

beforeEach(async () => {
  client = await connect((server) =>
    registerTools(server, kite, "https://pay.test/"),
  );
});

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const result = await client.callTool({ name, arguments: args });
  const [content] = result.content as { text: string }[];
  return { isError: result.isError, data: JSON.parse(content!.text) };
};

describe("tools", () => {
  it("has an SDK method for every operation in the spec", () => {
    const real = new Kite({
      baseUrl: "https://pay.test",
      auth: { rootKey: "root" },
    }) as unknown as Record<string, Record<string, unknown>>;

    for (const { operationId } of operations) {
      const [group, action] = operationId.split(".");
      expect(typeof real[group!]?.[action!], operationId).toBe("function");
    }
  });

  it("lists one tool per operation", async () => {
    const { tools } = await client.listTools();
    const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));

    expect(tools).toHaveLength(operations.length);
    expect(byName.payment_links_create!.inputSchema.required).toEqual(["body"]);
    expect(byName.payment_links_get!.annotations).toEqual({
      readOnlyHint: true,
      destructiveHint: false,
    });
    expect(byName.payment_links_delete!.annotations!.destructiveHint).toBe(
      true,
    );
    expect(byName.rates_get!.inputSchema.required).toEqual(["query"]);
  });

  it("creates a payment link and returns its pay URL", async () => {
    method("paymentLinks.create").mockResolvedValue({ data: link });
    const body = { title: "Pro plan", currency: "USD", amount: "49" };

    const result = await call("payment_links_create", { body });

    expect(calls["paymentLinks.create"]).toHaveBeenCalledWith({ body });
    expect(result).toEqual({
      isError: undefined,
      data: { ...link, url: `https://pay.test/pay/${id}` },
    });
  });

  it("returns structured content matching the output schema", async () => {
    method("paymentLinks.list").mockResolvedValue({ data: page });
    const { tools } = await client.listTools();
    const list = tools.find((tool) => tool.name === "payment_links_list")!;

    const result = await client.callTool({
      name: "payment_links_list",
      arguments: {},
    });

    expect(list.outputSchema!.required).toEqual([
      "data",
      "page",
      "pageSize",
      "total",
    ]);
    expect(result.structuredContent).toEqual(page);
  });

  it("fails when the API answers with something its schema doesn't allow", async () => {
    method("paymentLinks.get").mockResolvedValue({ data: { id } });

    const result = await client.callTool({
      name: "payment_links_get",
      arguments: { path: { id } },
    });

    expect(result.isError).toBe(true);
  });

  it("passes path and query through to the SDK", async () => {
    method("paymentLinks.list").mockResolvedValue({ data: page });
    method("paymentLinks.get").mockResolvedValue({ data: link });

    const list = await call("payment_links_list", {
      query: { reference: "order-1" },
    });
    const one = await call("payment_links_get", { path: { id } });

    expect(calls["paymentLinks.list"]).toHaveBeenCalledWith({
      query: { reference: "order-1" },
    });
    expect(list.data).toEqual(page);
    expect(calls["paymentLinks.get"]).toHaveBeenCalledWith({ path: { id } });
    expect(one.data).toEqual(link);
  });

  it("rejects input the API would refuse", async () => {
    const result = await client.callTool({
      name: "payment_links_create",
      arguments: { body: { title: "Pro plan", currency: "USD", amount: "-1" } },
    });

    expect(result.isError).toBe(true);
    expect(calls["paymentLinks.create"]).toBeUndefined();
  });

  it("reports a KiteError as a tool error", async () => {
    method("apiKeys.list").mockRejectedValue(
      new KiteError("Cannot access resource", 403, "Forbidden"),
    );

    expect(await call("api_keys_list")).toEqual({
      isError: true,
      data: {
        status: 403,
        code: "Forbidden",
        message: "Cannot access resource",
      },
    });
  });
});
