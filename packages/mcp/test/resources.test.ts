import { beforeEach, describe, expect, it } from "vitest";
import { KiteError } from "@kite-01/sdk";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { registerResources } from "../src/resources";
import { calls, connect, id, kite, link, method, page } from "./stub";

let client: Client;

beforeEach(async () => {
  client = await connect((server) => registerResources(server, kite));
});

describe("resources", () => {
  it("lists the app, chains, and the first page of links and transfers", async () => {
    method("paymentLinks.list").mockResolvedValue({ data: page });
    method("transfers.list").mockResolvedValue({
      data: { data: [{ id, status: "Settled" }] },
    });

    const { resources } = await client.listResources();
    const { resourceTemplates } = await client.listResourceTemplates();

    expect(resources).toEqual([
      expect.objectContaining({ uri: "kite://app", name: "app" }),
      expect.objectContaining({ uri: "kite://chains", name: "chains" }),
      expect.objectContaining({
        uri: `kite://payment-links/${id}`,
        name: "Pro plan",
        description: "order-1",
      }),
      expect.objectContaining({
        uri: `kite://transfers/${id}`,
        name: `Transfer ${id}`,
        description: "Settled",
      }),
    ]);
    expect(resourceTemplates.map((template) => template.uriTemplate)).toEqual([
      "kite://payment-links/{id}",
      "kite://transfers/{id}",
    ]);
  });

  it("lists nothing for what the key can't see", async () => {
    const forbidden = new KiteError("Cannot access resource", 403, "Forbidden");
    method("paymentLinks.list").mockRejectedValue(forbidden);
    method("transfers.list").mockRejectedValue(forbidden);

    const { resources } = await client.listResources();

    expect(resources.map((resource) => resource.uri)).toEqual([
      "kite://app",
      "kite://chains",
    ]);
  });

  it("reads a payment link", async () => {
    method("paymentLinks.get").mockResolvedValue({ data: link });

    const { contents } = await client.readResource({
      uri: `kite://payment-links/${id}`,
    });

    expect(calls["paymentLinks.get"]).toHaveBeenCalledWith({ path: { id } });
    expect(contents).toEqual([
      {
        uri: `kite://payment-links/${id}`,
        mimeType: "application/json",
        text: JSON.stringify(link),
      },
    ]);
  });

  it("reads the chains", async () => {
    method("chains.list").mockResolvedValue({ data: { data: [] } });

    const { contents } = await client.readResource({ uri: "kite://chains" });

    expect(contents).toEqual([
      {
        uri: "kite://chains",
        mimeType: "application/json",
        text: '{"data":[]}',
      },
    ]);
  });

  it("fails a read with Kite's status, code and message", async () => {
    method("transfers.get").mockRejectedValue(
      new KiteError("transfer", 404, "NotFound"),
    );

    await expect(
      client.readResource({ uri: `kite://transfers/${id}` }),
    ).rejects.toThrow("404 NotFound: transfer");
  });
});
