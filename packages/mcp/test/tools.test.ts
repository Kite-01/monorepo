import { beforeEach, describe, expect, it, vi } from "vitest";
import { KiteError, type Kite } from "@kite-01/sdk";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerTools } from "../src/tools";

const id = "5f0e7c5e-8f4c-4a8e-9a39-3d0f3c0b6a11";
const link = { id, title: "Pro plan", currency: "USD", amount: "49" };

const kite = {
  paymentLinks: { create: vi.fn(), list: vi.fn(), get: vi.fn() },
  transfers: { list: vi.fn(), get: vi.fn() },
  chains: { list: vi.fn() },
};

let client: Client;

beforeEach(async () => {
  vi.resetAllMocks();
  const server = new McpServer({ name: "kite", version: "0.0.0" });
  registerTools(server, kite as unknown as Kite, "https://pay.test/");

  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  client = new Client({ name: "test", version: "0.0.0" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
});

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const result = await client.callTool({ name, arguments: args });
  const [content] = result.content as { text: string }[];
  return { isError: result.isError, data: JSON.parse(content!.text) };
};

describe("tools", () => {
  it("lists every tool with its input schema", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      "create_payment_link",
      "list_payment_links",
      "get_payment_link",
      "list_transfers",
      "get_transfer",
      "list_chains",
    ]);
    expect(tools[0]!.inputSchema.required).toEqual([
      "title",
      "currency",
      "amount",
    ]);
  });

  it("creates a payment link and returns its pay URL", async () => {
    kite.paymentLinks.create.mockResolvedValue({ data: link });
    const body = {
      title: "Pro plan",
      currency: "USD",
      amount: "49",
      reference: "order-1",
      meta: { plan: "pro" },
      lineItems: [{ name: "Pro", price: "49", quantity: 1 }],
    };

    const result = await call("create_payment_link", body);

    expect(kite.paymentLinks.create).toHaveBeenCalledWith({ body });
    expect(result).toEqual({
      isError: undefined,
      data: { ...link, url: `https://pay.test/pay/${id}` },
    });
  });

  it("rejects input the API would refuse", async () => {
    const result = await client.callTool({
      name: "create_payment_link",
      arguments: { title: "Pro plan", currency: "USD", amount: "-1" },
    });

    expect(result.isError).toBe(true);
    expect(kite.paymentLinks.create).not.toHaveBeenCalled();
  });

  it("lists payment links by reference", async () => {
    kite.paymentLinks.list.mockResolvedValue({ data: { data: [link] } });

    const result = await call("list_payment_links", { reference: "order-1" });

    expect(kite.paymentLinks.list).toHaveBeenCalledWith({
      query: { reference: "order-1" },
    });
    expect(result.data).toEqual({ data: [link] });
  });

  it("gets a payment link", async () => {
    kite.paymentLinks.get.mockResolvedValue({ data: link });

    const result = await call("get_payment_link", { id });

    expect(kite.paymentLinks.get).toHaveBeenCalledWith({ path: { id } });
    expect(result.data).toEqual(link);
  });

  it("lists and gets transfers", async () => {
    kite.transfers.list.mockResolvedValue({ data: { data: [{ id }] } });
    kite.transfers.get.mockResolvedValue({ data: { id } });

    expect((await call("list_transfers", { status: "Settled" })).data).toEqual({
      data: [{ id }],
    });
    expect(kite.transfers.list).toHaveBeenCalledWith({
      query: { status: "Settled" },
    });

    expect((await call("get_transfer", { id })).data).toEqual({ id });
    expect(kite.transfers.get).toHaveBeenCalledWith({ path: { id } });
  });

  it("lists chains", async () => {
    kite.chains.list.mockResolvedValue({ data: [{ id: "base" }] });

    expect((await call("list_chains")).data).toEqual([{ id: "base" }]);
  });

  it("reports a KiteError as a tool error", async () => {
    kite.paymentLinks.get.mockRejectedValue(
      new KiteError("Cannot access resource", 403, "Forbidden"),
    );

    expect(await call("get_payment_link", { id })).toEqual({
      isError: true,
      data: {
        status: 403,
        code: "Forbidden",
        message: "Cannot access resource",
      },
    });
  });
});
